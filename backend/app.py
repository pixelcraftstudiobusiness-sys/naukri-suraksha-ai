"""Naukri Suraksha AI — Integrated FastAPI Backend (Stage 4 Final)."""
from __future__ import annotations

from collections import defaultdict, deque
from contextlib import asynccontextmanager
from datetime import datetime, timezone
import hashlib
import os
from pathlib import Path
import re
import time
from typing import Any, Dict, List, Literal, Optional

from urllib.parse import urlparse

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
import httpx
from pydantic import BaseModel, Field

from backend.database import decide_feedback, init_db, insert_feedback, list_feedback
from backend.security import (
    FREE_MAIL_DOMAINS,
    MEDIUM_PATTERNS,
    extract_domain,
    has_contextual_credential_request,
    has_contextual_fee_demand,
    is_safe_public_host,
    redact_pii,
    verify_moderator_key,
    wrap_untrusted_text,
)

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = BASE_DIR / "frontend"
INDEX_FILE = FRONTEND_DIR / "index.html"
DB_PATH = os.getenv("NAUKRI_DB_PATH", str(BASE_DIR / "naukri_suraksha.db"))
MODERATOR_KEY = os.getenv("NAUKRI_MODERATOR_KEY", "")

ENABLE_LIVE_DNS = os.getenv(
    "NAUKRI_ENABLE_LIVE_DNS", "true"
).lower() in {"1", "true", "yes"}

RATE_LIMIT_PER_MINUTE = int(
    os.getenv("NAUKRI_RATE_LIMIT_PER_MINUTE", "30")
)

ALLOWED_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "ALLOWED_ORIGINS",
        "http://127.0.0.1:8000,http://localhost:8000,"
        "http://127.0.0.1:3000,http://localhost:3000",
    ).split(",")
    if o.strip() and o.strip() != "*"
]

_RATE_BUCKETS: Dict[str, deque[float]] = defaultdict(deque)


def check_rate_limit(client_ip: str) -> None:
    now = time.monotonic()
    bucket = _RATE_BUCKETS[client_ip]

    while bucket and now - bucket[0] > 60.0:
        bucket.popleft()

    if len(bucket) >= RATE_LIMIT_PER_MINUTE:
        raise HTTPException(
            status_code=429,
            detail="Rate limit exceeded. Please retry shortly.",
        )

    bucket.append(now)


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db(DB_PATH)
    yield


app = FastAPI(
    title="Naukri Suraksha AI",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "X-Moderator-Key"],
)

if FRONTEND_DIR.exists():
    app.mount(
        "/static",
        StaticFiles(directory=str(FRONTEND_DIR)),
        name="static",
    )


class AnalyzeRequest(BaseModel):
    job_text: str = Field("", max_length=8000)
    company_url: Optional[str] = Field(None, max_length=500)
    recruiter_email: Optional[str] = Field(None, max_length=320)
    language: Literal["en", "hi"] = "en"
    consent_accepted: bool = Field(...)


class FeedbackRequest(BaseModel):
    submission_id: str = Field(..., min_length=4, max_length=64)
    outcome: Literal[
        "confirmed_suspicious",
        "false_alarm",
        "verified_genuine",
        "unknown",
    ]
    confidence: Literal["low", "medium", "high"] = "medium"
    notes: str = Field("", max_length=1000)


class ModerationDecisionRequest(BaseModel):
    status: Literal[
        "corroborated",
        "disputed",
        "verified",
        "rejected",
    ]
    reviewer_note: str = Field("", max_length=500)


async def query_doh(
    client: httpx.AsyncClient,
    name: str,
    rrtype: str,
):
    res = await client.get(
        "https://cloudflare-dns.com/dns-query",
        params={"name": name, "type": rrtype},
        headers={"accept": "application/dns-json"},
    )

    return (
        res.json().get("Answer", [])
        if res.status_code == 200
        else None
    )


async def check_company_website(
    raw_url: Optional[str],
    domain: Optional[str],
) -> Dict[str, Any]:
    """Fail closed until connection-time SSRF protection is implemented."""

    return {
        "domain": domain,
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "status": "UNAVAILABLE",
        "source": "Disabled pending connection-time SSRF protection",
        "http_status": None,
        "page_title": None,
        "proves": (
            "Website reachability is not proof of company identity, "
            "recruiter identity, or vacancy authenticity."
        ),
        "reason": (
            "live_fetch_disabled_until_validated_ip_pinning_is_implemented"
        ),
    }


async def check_dns_records(domain: str) -> Dict[str, Any]:
    checked_at = datetime.now(timezone.utc).isoformat()

    record: Dict[str, Any] = {
        "domain": domain,
        "checked_at": checked_at,
        "status": "UNAVAILABLE",
        "source": "Cloudflare DNS-over-HTTPS",
        "proves": (
            "DNS mail/policy configuration only; does NOT prove "
            "employer legitimacy or vacancy authenticity."
        ),
        "mx_present": None,
        "spf_present": None,
        "dmarc_present": None,
        "reason": None,
    }

    if not ENABLE_LIVE_DNS:
        record["reason"] = "live_dns_disabled"
        return record

    safe, reason = is_safe_public_host(domain)

    if not safe:
        record["reason"] = reason
        return record

    try:
        async with httpx.AsyncClient(
            timeout=4.0,
            follow_redirects=False,
        ) as client:
            mx_ans = await query_doh(client, domain, "MX")
            txt_ans = await query_doh(client, domain, "TXT")
            dmarc_ans = await query_doh(
                client,
                f"_dmarc.{domain}",
                "TXT",
            )

        if mx_ans is not None:
            record["mx_present"] = len(mx_ans) > 0
            record["status"] = "VERIFIED"

        if txt_ans is not None:
            record["spf_present"] = (
                "v=spf1"
                in " ".join(
                    str(a.get("data", "")) for a in txt_ans
                ).lower()
            )

        if dmarc_ans is not None:
            record["dmarc_present"] = (
                "v=dmarc1"
                in " ".join(
                    str(a.get("data", "")) for a in dmarc_ans
                ).lower()
            )

        if (
            mx_ans is None
            and txt_ans is None
            and dmarc_ans is None
        ):
            record["reason"] = "doh_non_200"

    except Exception as exc:
        record["status"] = "UNAVAILABLE"
        record["reason"] = f"lookup_failed:{type(exc).__name__}"

    return record


@app.get("/")
def serve_index():
    return (
        FileResponse(INDEX_FILE)
        if INDEX_FILE.exists()
        else {"service": "Naukri Suraksha AI", "status": "ok"}
    )


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "version": "1.0.0",
        "live_dns_enabled": ENABLE_LIVE_DNS,
        "llm_integration": "planned_not_active",
        "ocr_integration": "planned_not_active",
    }


@app.post("/api/analyze")
async def analyze_job(req: AnalyzeRequest, request: Request):
    check_rate_limit(
        request.client.host if request.client else "unknown"
    )

    if not req.consent_accepted:
        raise HTTPException(
            status_code=400,
            detail=(
                "Explicit consent is required before analyzing "
                "job details."
            ),
        )

    if (
        not req.job_text.strip()
        and not req.company_url
        and not req.recruiter_email
    ):
        raise HTTPException(
            status_code=400,
            detail=(
                "Provide job text, a company URL, or a recruiter email."
            ),
        )

    company_domain, company_err = extract_domain(req.company_url)

    if company_err:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid company_url: {company_err}",
        )

    recruiter_domain, recruiter_err = extract_domain(
        req.recruiter_email
    )

    if recruiter_err:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid recruiter_email: {recruiter_err}",
        )

    checked_at = datetime.now(timezone.utc).isoformat()
    raw_text = req.job_text
    _delimited = wrap_untrusted_text(raw_text)
    text_lower = raw_text.lower()

    score = 0
    critical_alerts = []
    warnings = []
    positives = []
    audit_checks = []

    cred_flag = has_contextual_credential_request(raw_text)
    fee_flag = has_contextual_fee_demand(raw_text)

    if cred_flag:
        score += 45
        critical_alerts.append({
            "code": "CREDENTIAL_REQUEST",
            "detail": (
                "Message appears to request OTP, PIN, CVV, "
                "or banking credentials."
            ),
        })

    if fee_flag:
        score += 40
        critical_alerts.append({
            "code": "ADVANCE_FEE_DEMAND",
            "detail": (
                "Message mentions an upfront registration, deposit, "
                "training, or kit fee."
            ),
        })

    for pattern, label, weight in MEDIUM_PATTERNS:
        if re.search(pattern, text_lower):
            score += weight
            warnings.append({
                "signal": label,
                "weight": weight,
                "basis": "deterministic_rule",
            })

    recruiter_status = "UNVERIFIED"

    if recruiter_domain:
        if recruiter_domain in FREE_MAIL_DOMAINS:
            score += 15
            warnings.append({
                "signal": (
                    "Free webmail recruiter address "
                    "(mild caution; common among small/local employers)"
                ),
                "weight": 15,
                "basis": "fairness_rule",
            })
        else:
            recruiter_status = "UNVERIFIED"
            positives.append(
                f"Recruiter uses non-free domain ({recruiter_domain}); "
                "verify via official careers page."
            )

    domain_match_status = "UNVERIFIED"

    if company_domain and recruiter_domain:
        if company_domain == recruiter_domain:
            domain_match_status = "VERIFIED"
            positives.append(
                "Recruiter email domain matches provided company "
                "website domain."
            )
        else:
            domain_match_status = "MISMATCH"
            score += 20
            warnings.append({
                "signal": (
                    f"Recruiter domain ({recruiter_domain}) differs "
                    f"from company domain ({company_domain})"
                ),
                "weight": 20,
                "basis": "domain_comparison",
            })

    website_info = await check_company_website(
        req.company_url,
        company_domain,
    )
    audit_checks.append(website_info)

    dns_status = "UNAVAILABLE"

    if company_domain:
        dns_info = await check_dns_records(company_domain)
        audit_checks.append(dns_info)
        dns_status = dns_info["status"]

        if dns_info.get("mx_present"):
            positives.append(
                f"Domain {company_domain} has MX records "
                "(mail routing config only, not legitimacy)."
            )

        if (
            dns_info.get("spf_present")
            and dns_info.get("dmarc_present")
        ):
            positives.append(
                "SPF and DMARC records detected on company domain."
            )

    score = min(score, 100)

    risk_level = (
        "Critical"
        if (critical_alerts or score >= 75)
        else "High"
        if score >= 50
        else "Medium"
        if score >= 25
        else "Low"
    )

    offer_truth_map = [
        {
            "node": "company_identity",
            "status": "UNVERIFIED",
            "note": "Requires independent MCA21/registry check.",
        },
        {
            "node": "official_company_website",
            "status": website_info["status"],
            "note": (
                "Website reachability only; does not prove company "
                "or vacancy legitimacy."
                if website_info["http_status"] is not None
                else (
                    "Live website check unavailable: "
                    f"{website_info['reason'] or 'not checked'}."
                )
            ),
        },
        {
            "node": "job_vacancy",
            "status": "UNVERIFIED",
            "note": "Cross-check role on official careers portal.",
        },
        {
            "node": "recruiter_identity",
            "status": "UNVERIFIED",
            "note": (
                "Confirm via corporate directory or LinkedIn."
            ),
        },
        {
            "node": "recruiter_email_domain",
            "status": recruiter_status,
            "note": recruiter_domain or "Not provided.",
        },
        {
            "node": "contact_details",
            "status": "UNVERIFIED",
            "note": "PII redacted in preview; verify independently.",
        },
        {
            "node": "payment_requests",
            "status": "MISMATCH" if fee_flag else "UNVERIFIED",
            "note": (
                "Upfront fee demand detected."
                if fee_flag
                else "No explicit fee demand detected."
            ),
        },
        {
            "node": "technical_domain_evidence",
            "status": domain_match_status,
            "note": "Domain consistency check.",
        },
        {
            "node": "user_reports_moderation",
            "status": "UNAVAILABLE",
            "note": (
                "Moderated community feeds are not auto-joined in v1.0."
            ),
        },
    ]

    submission_id = hashlib.sha256(
        (
            f"{raw_text[:160]}|{company_domain or ''}|"
            f"{recruiter_domain or ''}"
        ).encode("utf-8")
    ).hexdigest()[:12]

    explanation = (
        f"जोखिम स्तर: {risk_level} (अनुमानित स्कोर {score}/100)। "
        "यह केवल निर्णय-सहायता है—कानूनी निष्कर्ष या सुरक्षा गारंटी नहीं।"
        if req.language == "hi"
        else (
            f"Risk level: {risk_level} (heuristic score {score}/100). "
            "Decision-support only—not a legal finding or safety guarantee."
        )
    )

    return {
        "submission_id": submission_id,
        "checked_at": checked_at,
        "risk_level": risk_level,
        "heuristic_risk_score": score,
        "score_disclaimer": (
            "Uncalibrated heuristic score, not a calibrated "
            "probability of fraud."
        ),
        "critical_alerts": critical_alerts,
        "redacted_input_preview": redact_pii(raw_text[:300]),
        "warnings": warnings,
        "positive_signals": positives,
        "offer_truth_map": offer_truth_map,
        "unverified_manual_checks": [
            (
                "MCA21 corporate registration (CIN/LLPIN) — "
                "UNAVAILABLE via automated API; verify manually."
            ),
            (
                "Specific job opening on official careers portal "
                "— UNVERIFIED."
            ),
            (
                "In-person interview venue & HR identity — UNVERIFIED."
            ),
        ],
        "verification_audit": audit_checks,
        "next_actions": [
            (
                "Find the company's official website independently "
                "rather than trusting forwarded links."
            ),
            (
                "Verify the opening on the official careers page "
                "or via independently sourced contact details."
            ),
            (
                "Never pay upfront fees or share OTP, UPI PIN, CVV, "
                "or banking passwords."
            ),
            (
                "If money or sensitive data was compromised, "
                "report via cybercrime.gov.in."
            ),
        ],
        "explanation": explanation,
    }


@app.post("/api/feedback")
def submit_feedback(fb: FeedbackRequest, request: Request):
    check_rate_limit(
        request.client.host if request.client else "unknown"
    )

    now_iso = datetime.now(timezone.utc).isoformat()
    redacted_notes = redact_pii(fb.notes.strip())

    entry_id = hashlib.sha256(
        (
            f"{fb.submission_id}|{fb.outcome}|"
            f"{redacted_notes.lower()}"
        ).encode("utf-8")
    ).hexdigest()[:12]

    if not insert_feedback(
        DB_PATH,
        entry_id,
        fb.submission_id,
        fb.outcome,
        fb.confidence,
        redacted_notes,
        now_iso,
    ):
        raise HTTPException(
            status_code=409,
            detail="Duplicate feedback suppressed.",
        )

    return {
        "id": entry_id,
        "submission_id": fb.submission_id,
        "outcome": fb.outcome,
        "confidence": fb.confidence,
        "redacted_notes": redacted_notes,
        "moderation_status": "pending_human_review",
        "auto_model_update": False,
        "recorded_at": now_iso,
    }


@app.get("/api/moderation/queue")
def get_moderation_queue(
    status: Optional[
        Literal[
            "pending_human_review",
            "corroborated",
            "disputed",
            "verified",
            "rejected",
        ]
    ] = "pending_human_review",
    x_moderator_key: Optional[str] = Header(default=None),
):
    ok, reason = verify_moderator_key(
        x_moderator_key,
        MODERATOR_KEY,
    )

    if not ok:
        raise HTTPException(
            status_code=(
                503 if reason == "moderator_not_configured" else 403
            ),
            detail=f"Moderator access denied: {reason}",
        )

    items = list_feedback(DB_PATH, status=status)

    return {
        "items": items,
        "count": len(items),
    }


@app.post("/api/moderation/{feedback_id}/decide")
def decide_feedback_endpoint(
    feedback_id: str,
    decision: ModerationDecisionRequest,
    x_moderator_key: Optional[str] = Header(default=None),
):
    ok, reason = verify_moderator_key(
        x_moderator_key,
        MODERATOR_KEY,
    )

    if not ok:
        raise HTTPException(
            status_code=(
                503 if reason == "moderator_not_configured" else 403
            ),
            detail=f"Moderator access denied: {reason}",
        )

    now_iso = datetime.now(timezone.utc).isoformat()

    if not decide_feedback(
        DB_PATH,
        feedback_id,
        decision.status,
        redact_pii(decision.reviewer_note),
        now_iso,
    ):
        raise HTTPException(
            status_code=404,
            detail="Feedback record not found.",
        )

    return {
        "id": feedback_id,
        "moderation_status": decision.status,
        "updated_at": now_iso,
    } 
    
