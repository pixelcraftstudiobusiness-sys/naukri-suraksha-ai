"""Security helpers for Naukri Suraksha AI."""
from __future__ import annotations

import hmac
import html
import ipaddress
import re
import socket
from typing import Iterator, Optional, Tuple
from urllib.parse import urlparse

FREE_MAIL_DOMAINS = {
    "gmail.com", "yahoo.com", "outlook.com", "hotmail.com",
    "proton.me", "icloud.com", "rediffmail.com",
}

BLOCKED_HOSTS = {
    "localhost", "localhost.localdomain", "metadata", "metadata.google.internal",
}

MEDIUM_PATTERNS = [
    (r"\b(?:guaranteed job|no interview|daily payout|earn\s+\d+k?\s+daily|typing work|copy.?paste|telegram only|whatsapp only)\b", "High-pressure or unrealistic job claim", 18),
    (r"\b(?:urgent|within\s+\d+\s+hours|turant|jaldi apply|last chance|act now|expires today)\b", "Urgency or pressure tactic", 10),
]

CRITICAL_CREDENTIAL_RE = re.compile(
    r"(?:\b(?:otp|one[\s-]?time password|upi[\s-]?pin|cvv|mpin|netbanking password|bank password|atm pin|aadhaar|aadhar)\b|ओटीपी|आधार(?:\s*नंबर)?|बैंक\s*ओटीपी|यूपीआई\s*पिन|बैंक\s*पिन)", re.I
)
REQUEST_VERB_RE = re.compile(
    r"(?:\b(?:share|send|enter|provide|give|verify|submit|forward|ask|request|demand|tell|fill in)\b|bhejo|dijiye|bataye|साझा\s*करें|शेयर\s*करें|भेजें|भेजो|दर्ज\s*करें|बताएं|बताइए|दीजिए|प्रदान\s*करें|मांगें|माँगें|बताओ|देना|दें|मांगता|मांगती|मांगते)", re.I
)
ADVANCE_FEE_RE = re.compile(
    r"(?:\b(?:registration\s+fees?|security\s+deposit|refundable\s+deposit|training\s+fees?|laptop\s+courier|form\s+fees?|fees?\s+dena|paise\s+bhejo|advance\s+payment|processing\s+fees?|interview\s+fees?|joining\s+fees?|job\s+fees?|application\s+fees?)\b|रजिस्ट्रेशन\s*फीस|रजिस्ट्रेशन\s*शुल्क|पंजीकरण\s*शुल्क|सुरक्षा\s*जमा|अग्रिम\s*भुगतान|ट्रेनिंग\s*फीस|फॉर्म\s*फीस|जॉइनिंग\s*फीस|नौकरी\s*की\s*फीस|आवेदन\s*शुल्क|इंटरव्यू\s*फीस)", re.I
)

CREDENTIAL_NEGATION_BEFORE_RE = re.compile(
    r"(?:\b(?:never|do\s+not|don't|dont|must\s+not|should\s+not|avoid|not\s+required\s+to|not\s+needed\s+to)\b|कभी\s+नहीं|मत|नहीं|नही)[^.!?।;\n]{0,70}\b(?:share|send|enter|provide|give|submit|forward|tell|ask|request)\b[^.!?।;\n]{0,35}$", re.I
)
CREDENTIAL_NEGATION_AFTER_RE = re.compile(
    r"^\s*(?:मत|नहीं|नही|कभी\s+नहीं|never|do\s+not|don't|dont|must\s+not|should\s+not)\s*(?:send|share|provide|give|enter|submit|भेजें|भेजो|देना|दें|दीजिए|बताएं|बताइए|मांगें|माँगें)", re.I
)
CREDENTIAL_NEGATION_SUFFIX_RE = re.compile(r"(?:(?:कभी\s+)?(?:नहीं|नही)\s*(?:मांगते|मांगती|मांगता|माँगते|माँगती|माँगता|मांगते\s+हैं)|never\s+ask|do\s+not\s+ask|don't\s+ask)\s*$", re.I)
FEE_NEGATION_BEFORE_RE = re.compile(r"\b(?:no|without|zero|free|waived|not\s+required|not\s+needed|not\s+charged|never\s+charge|do\s+not\s+charge|don't\s+charge)\b[^.!?।;\n]{0,35}$", re.I)
FEE_NEGATION_AFTER_RE = re.compile(
    r"(?:\b(?:is\s+not\s+required|isn't\s+required|not\s+required|will\s+not\s+be\s+charged|not\s+charged|waived|free\s+of\s+charge)\b|नहीं\s*लगेगी|नहीं\s*लगेगा|नहीं\s*देना|नहीं\s*देनी|नहीं\s*लिया\s*जाएगा|नहीं\s*लिया\s*जाएगी)", re.I
)
SENTENCE_SPLIT_RE = re.compile(r"[.!?।;\n]+")

PHONE_RE = re.compile(r"(?<!\d)(?:\+91[\s-]?)?[6-9]\d{9}(?!\d)")
AADHAAR_RE = re.compile(r"(?<!\d)\d{4}[\s-]?\d{4}[\s-]?\d{4}(?!\d)")
PAN_RE = re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b", re.I)
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
UPI_RE = re.compile(r"\b[A-Za-z0-9._-]+@(?:okaxis|okicici|oksbi|ybl|paytm|ibl|axl)\b", re.I)
CODE_RE = re.compile(r"\b(otp|pin|cvv)\s*(?:is|:|-)?\s*\d{3,8}\b", re.I)


def _normalize_hostname(host: str) -> Tuple[Optional[str], Optional[str]]:
    if not host:
        return None, "missing_hostname"
    host = host.strip().rstrip(".")
    if not host:
        return None, "missing_hostname"
    if any(ord(ch) < 33 or ord(ch) == 127 for ch in host) or any(ch in host for ch in r"\\/@?#%"):
        return None, "invalid_hostname_characters"
    try:
        ip_obj = ipaddress.ip_address(host)
        if not ip_obj.is_global or ip_obj.is_multicast:
            return None, "blocked_non_public_ip"
        return str(ip_obj), None
    except ValueError:
        pass
    try:
        ascii_host = host.encode("idna").decode("ascii").lower()
    except UnicodeError:
        return None, "invalid_idna_hostname"
    if ascii_host in BLOCKED_HOSTS or ascii_host.endswith((".local", ".internal", ".localhost")):
        return None, "blocked_internal_hostname"
    if len(ascii_host) > 253:
        return None, "hostname_too_long"
    labels = ascii_host.split(".")
    if len(labels) < 2:
        return None, "invalid_email_domain"
    for label in labels:
        if not label or len(label) > 63 or not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]*[a-z0-9])?", label):
            return None, "invalid_hostname_format"
    return ascii_host.removeprefix("www."), None


def extract_domain(raw: Optional[str]) -> Tuple[Optional[str], Optional[str]]:
    if raw is None or not raw.strip():
        return None, None
    value = raw.strip()
    if any(ord(ch) < 32 or ord(ch) == 127 for ch in value):
        return None, "invalid_control_character"
    if any(ch.isspace() for ch in value):
        return None, "invalid_whitespace_in_input"
    if "\\" in value:
        return None, "invalid_backslash_in_input"
    if "@" in value and "://" not in value:
        if value.count("@") != 1:
            return None, "invalid_email_format"
        local, domain = value.rsplit("@", 1)
        if not local or not domain or len(local) > 64 or len(value) > 320:
            return None, "invalid_email_format"
        if not re.fullmatch(r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+", local):
            return None, "invalid_email_format"
        return _normalize_hostname(domain)
    candidate = value if "://" in value else f"https://{value}"
    try:
        parsed = urlparse(candidate)
        hostname, port = parsed.hostname, parsed.port
    except ValueError:
        return None, "invalid_url_format"
    if parsed.scheme.lower() not in {"http", "https"}:
        return None, "unsupported_url_scheme"
    if not hostname:
        return None, "missing_hostname"
    if parsed.username is not None or parsed.password is not None:
        return None, "url_credentials_not_allowed"
    if port is not None and port not in {80, 443}:
        return None, "non_standard_port_blocked"
    return _normalize_hostname(hostname)


def is_safe_public_host(host: str) -> Tuple[bool, str]:
    if not host:
        return False, "missing_hostname"
    normalized, error = _normalize_hostname(host)
    if error:
        return False, error
    try:
        ip_obj = ipaddress.ip_address(normalized)
        return (True, "ok") if ip_obj.is_global and not ip_obj.is_multicast else (False, "blocked_non_public_ip")
    except ValueError:
        pass
    try:
        results = socket.getaddrinfo(normalized, None, family=socket.AF_UNSPEC, type=socket.SOCK_STREAM)
        if not results:
            return False, "unresolvable_host"
        addresses = set()
        for result in results:
            address = result[4][0].split("%", 1)[0]
            ip_obj = ipaddress.ip_address(address)
            if not ip_obj.is_global or ip_obj.is_multicast:
                return False, "blocked_non_public_ip"
            addresses.add(str(ip_obj))
        return (True, "ok") if addresses else (False, "unresolvable_host")
    except socket.gaierror:
        return False, "dns_resolution_error"
    except (ValueError, OSError):
        return False, "dns_resolution_error"


def redact_pii(text: str) -> str:
    if not text:
        return ""
    out = CODE_RE.sub(r"\1 [CODE_REDACTED]", text)
    out = UPI_RE.sub("[UPI_REDACTED]", out)
    out = EMAIL_RE.sub("[EMAIL_REDACTED]", out)
    out = AADHAAR_RE.sub("[ID_NUM_REDACTED]", out)
    out = PAN_RE.sub("[PAN_REDACTED]", out)
    out = PHONE_RE.sub("[PHONE_REDACTED]", out)
    return out


def wrap_untrusted_text(text: str) -> str:
    cleaned = html.escape(text or "", quote=False)
    return f"<UNTRUSTED_JOB_TEXT>\n{cleaned}\n</UNTRUSTED_JOB_TEXT>"


def _iter_sentences(text: str) -> Iterator[Tuple[int, int, str]]:
    start = 0
    for boundary in SENTENCE_SPLIT_RE.finditer(text):
        end = boundary.start()
        if text[start:end].strip():
            left = start + len(text[start:end]) - len(text[start:end].lstrip())
            right = start + len(text[start:end].rstrip())
            yield left, right, text[left:right]
        start = boundary.end()
    if text[start:].strip():
        left = start + len(text[start:]) - len(text[start:].lstrip())
        right = start + len(text[start:].rstrip())
        yield left, right, text[left:right]


def _get_sentence(text: str, start: int, end: int) -> str:
    for left, right, sentence in _iter_sentences(text):
        if left <= start and end <= right:
            return sentence
    return ""


def _is_credential_negated(sentence: str, start: int, end: int) -> bool:
    before, after = sentence[:start], sentence[end:]
    return bool(
        CREDENTIAL_NEGATION_BEFORE_RE.search(before)
        or CREDENTIAL_NEGATION_AFTER_RE.search(after)
        or CREDENTIAL_NEGATION_SUFFIX_RE.search(after)
    )


def _is_fee_negated(sentence: str, start: int, end: int) -> bool:
    before, after = sentence[:start], sentence[end:]
    return bool(FEE_NEGATION_BEFORE_RE.search(before) or FEE_NEGATION_AFTER_RE.search(after))


def has_contextual_credential_request(text: str) -> bool:
    if not text:
        return False
    for left, right, sentence in _iter_sentences(text):
        for match in CRITICAL_CREDENTIAL_RE.finditer(sentence):
            if _is_credential_negated(sentence, match.start(), match.end()):
                continue
            if REQUEST_VERB_RE.search(sentence):
                return True
    return False


def has_contextual_fee_demand(text: str) -> bool:
    if not text:
        return False
    for left, right, sentence in _iter_sentences(text):
        for match in ADVANCE_FEE_RE.finditer(sentence):
            if not _is_fee_negated(sentence, match.start(), match.end()):
                return True
    return False


def verify_moderator_key(provided: Optional[str], expected: str) -> Tuple[bool, str]:
    if not expected:
        return False, "moderator_not_configured"
    if not provided:
        return False, "missing_moderator_key"
    if not hmac.compare_digest(str(provided), str(expected)):
        return False, "invalid_moderator_key"
    return True, "ok"
