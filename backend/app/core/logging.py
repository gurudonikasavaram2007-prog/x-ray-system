"""PHI-safe structured logging and patient identifier anonymization."""

import hashlib
import logging
import re
from typing import Any, Dict

from app.core.config import get_settings

PHI_KEYS = {
    "full_name",
    "patient_name",
    "name",
    "date_of_birth",
    "dob",
    "mrn",
    "email",
    "phone",
    "address",
}

_EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")


def anonymize_patient_ref(mrn: str) -> str:
    """Return a deterministic non-reversible anonymized reference for a patient MRN."""
    settings = get_settings()
    digest = hashlib.sha256(f"{settings.secret_key}:{mrn}".encode("utf-8")).hexdigest()
    return f"PT-REF-{digest[:10].upper()}"


def scrub_phi_dict(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Recursively redact sensitive PHI keys from dictionaries before logging."""
    cleaned: Dict[str, Any] = {}
    for key, value in payload.items():
        if key.lower() in PHI_KEYS:
            cleaned[key] = "[REDACTED]"
        elif isinstance(value, dict):
            cleaned[key] = scrub_phi_dict(value)
        elif isinstance(value, str):
            cleaned[key] = _EMAIL_RE.sub("[REDACTED_EMAIL]", value)
        else:
            cleaned[key] = value
    return cleaned


class PHIScrubbingFilter(logging.Filter):
    """Logging filter that scrubs email patterns from log messages."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            record.msg = _EMAIL_RE.sub("[REDACTED_EMAIL]", record.msg)
        return True


def configure_logging() -> logging.Logger:
    """Configure root application logger with PHI scrubbing enabled."""
    logger = logging.getLogger("medvision")
    if not logger.handlers:
        handler = logging.StreamHandler()
        formatter = logging.Formatter(
            "%(asctime)s | %(levelname)s | %(name)s | %(message)s"
        )
        handler.setFormatter(formatter)
        handler.addFilter(PHIScrubbingFilter())
        logger.addHandler(handler)
    logger.setLevel(logging.INFO)
    logger.propagate = False
    return logger


logger = configure_logging()
