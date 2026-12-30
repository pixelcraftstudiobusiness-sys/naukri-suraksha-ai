"""Security, SSRF, PII redaction, and prompt-isolation helpers for Naukri Suraksha AI."""
from __future__ import annotations

import hmac
import ipaddress
import re
import socket
from typing import Optional, Tuple
from urllib.parse import urlparse

FREE_MAIL_DOMAINS = {"gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "proton.me", "icloud.com", "rediffmail.com   
                     
NEGATION_PREFIX_RE = re.compile(
    r"(?:\b(?:never|do not|don't|dont|avoid|beware of|warning)\b|मत|नहीं|नही|कभी नहीं|kabhi nahi|nahi dena)[^.!\?\n]{0,70}$",
    re.IGNORECASE
)
CRITICAL_CREDENTIAL_RE = re.compile(
    r"(?:\b(?:otp|one[\s-]?time password|upi pin|cvv|mpin|netbanking password|bank password|atm pin|aadhaar|aadhar)\b|ओटीपी|आधार(?:\s*नंबर)?|बैंक\s*ओटीपी)",
    re.IGNORECASE
)
REQUEST_VERB_RE = re.compile(
    r"(?:\b(?:share|send|enter|provide|give|verify|bhejo|do|dijiye|bataye|submit|forward)\b|साझा(?:\s*करें|\s*करो)?|भेजें|भेजो|दें|दीजिए|बताएं|बताइए|जमा\s*करें|शेयर\s*करें|भरें)",
    re.IGNORECASE
)
ADVANCE_FEE_RE = re.compile(
    r"(?:\b(?:registration\s+fees?|security\s+deposit|refundable\s+deposit|training\s+fee|laptop\s+courier|form\s+fees?|fees?\s+dena|paise\s+bhejo|advance\s+payment|processing\s+fee|interview\s+fee)\b|रजिस्ट्रेशन\s*फीस|रजिस्ट्रेशन\s*शुल्क|पंजीकरण\s*शुल्क|सिक्योरिटी\s*डिपॉजिट|ट्रेनिंग\s*फीस|फॉर्म\s*फीस|अग्रिम\s*भुगतान|पैसे\s*भेजें|पैसे\s*जमा\s*करें|फीस\s*जमा\s*करें)",
    re.IGNORECASE
)

REQUEST_VERB_RE = re.compile(r"\b(share|send|enter|provide|give|verify|bhejo|do|dijiye|bataye|submit|forward)\b", re.IGNORECASE)
ADVANCE_FEE_RE = re.compile(r"(registration fee|security deposit|refundable deposit|training fee|laptop courier|form fees?|fees? dena|paise bhejo|advance payment|processing fee|interview fee)", re.IGNORECASE)
MEDIUM_PATTERNS = [
    (r"(guaranteed job|no interview|daily payout|earn \d+k? daily|typing work|copy.?paste|telegram only|whatsapp only)", "High-pressure or unrealistic job claim", 18),
    (r"(urgent|within \d+ hours|turant|jaldi apply|last chance|act now|expires today)", "Urgency or pressure tactic", 10),
]

def redact_pii(text: str) -> str:
    if not text:
        return ""
    out = re.sub(r"\b(?:\+91[\s-]?)?[6-9]\d{9}\b", "[PHONE_REDACTED]", text)
    out = re.sub(r"\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b", "[ID_NUM_REDACTED]", out)
    out = re.sub(r"\b[A-Z]{5}\d{4}[A-Z]\b", "[PAN_REDACTED]", out, flags=re.IGNORECASE)
    out = re.sub(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", "[EMAIL_REDACTED]", out)
    out = re.sub(r"\b[a-zA-Z0-9._-]+@(okaxis|okicici|oksbi|ybl|paytm|ibl|axl)\b", "[UPI_REDACTED]", out, flags=re.IGNORECASE)
    out = re.sub(r"\b(otp|pin|cvv)\s*(?:is|:|-)?\s*\d{3,8}\b", r"\1 [CODE_REDACTED]", out, flags=re.IGNORECASE)
    return out

def wrap_untrusted_text(text: str) -> str:
    cleaned = text.replace("`" * 3, "'''")
    return f"<UNTRUSTED_JOB_TEXT>\n{cleaned}\n</UNTRUSTED_JOB_TEXT>"

def extract_domain(raw: Optional[str]) -> Tuple[Optional[str], Optional[str]]:
    if raw is None or not raw.strip():
        return None, None
    val = raw.strip().lower()
    if any(ch.isspace() for ch in val):
        return None, "invalid_whitespace_in_input"
    if "@" in val and "://" not in val:
        parts = val.split("@")
        if len(parts) != 2 or not parts[0] or not parts[1]:
            return None, "invalid_email_format"
        host = parts[1].strip("/").split(":")[0].rstrip(".")
        if "." not in host:
            return None, "invalid_email_domain"
        return host.removeprefix("www."), None
    candidate = val if "://" in val else f"https://{val}"
    parsed = urlparse(candidate)
    if parsed.scheme not in {"http", "https"}:
        return None, "unsupported_url_scheme"
    if not parsed.hostname:
        return None, "missing_hostname"
    host = parsed.hostname.rstrip(".").removeprefix("www.")
    if host in BLOCKED_HOSTS or host.endswith(".local") or host.endswith(".internal"):
        return None, "blocked_internal_hostname"
    try:
        ip_obj = ipaddress.ip_address(host)
        if (ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local or
                ip_obj.is_reserved or ip_obj.is_multicast or ip_obj.is_unspecified):
            return None, "blocked_non_public_ip"
    except ValueError:
        pass
    return host, None

def is_safe_public_host(host: str) -> Tuple[bool, str]:
    if not host or host in BLOCKED_HOSTS or host.endswith(".local") or host.endswith(".internal"):
        return False, "blocked_internal_hostname"
    try:
        ip_obj = ipaddress.ip_address(host)
        if ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local or ip_obj.is_reserved or ip_obj.is_multicast or ip_obj.is_unspecified:
            return False, "blocked_non_public_ip"
        return True, "ok"
    except ValueError:
        pass
    try:
        infos = socket.getaddrinfo(host, None)
        if not infos:
            return False, "unresolvable_host"
        for info in infos:
            ip_obj = ipaddress.ip_address(info[4][0])
            if ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local or ip_obj.is_reserved or ip_obj.is_multicast or ip_obj.is_unspecified:
                return False, "blocked_non_public_ip"
        return True, "ok"
    except Exception:
        return False, "dns_resolution_error"

def has_contextual_credential_request(text: str) -> bool:
    for m in CRITICAL_CREDENTIAL_RE.finditer(text):
        prefix = text[max(0, m.start() - 65) : m.start()]
        window = text[max(0, m.start() - 45) : min(len(text), m.end() + 45)]
        if NEGATION_PREFIX_RE.search(prefix):
            continue
        if REQUEST_VERB_RE.search(window):
            return True
    return False

def has_contextual_fee_demand(text: str) -> bool:
    for m in ADVANCE_FEE_RE.finditer(text):
        prefix = text[max(0, m.start() - 55) : m.start()]
        if NEGATION_PREFIX_RE.search(prefix):
            continue
        return True
    return False

def verify_moderator_key(provided: Optional[str], expected: str) -> Tuple[bool, str]:
    if not expected:
        return False, "moderator_not_configured"
    if not provided:
        return False, "missing_moderator_key"
    if not hmac.compare_digest(provided, expected):
        return False, "invalid_moderator_key"
    return True, "ok"
