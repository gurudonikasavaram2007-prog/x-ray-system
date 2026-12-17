"""Audit logging service that persists immutable PHI-safe audit records."""

from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

from app.core.logging import logger, scrub_phi_dict
from app.models.audit import AuditLog
from app.models.user import User


def record_audit_event(
    db: Session,
    *,
    action: str,
    resource_type: str,
    resource_id: str | int,
    actor: Optional[User] = None,
    actor_role: str = "system",
    patient_ref: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None,
    commit: bool = True,
) -> AuditLog:
    """Persist an audit log entry and emit a PHI-scrubbed application log."""
    safe_details = scrub_phi_dict(details or {})
    entry = AuditLog(
        actor_id=actor.id if actor else None,
        actor_role=actor.role if actor else actor_role,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id),
        patient_ref=patient_ref,
        details_json=safe_details,
    )
    db.add(entry)
    if commit:
        db.commit()
        db.refresh(entry)

    logger.info(
        "audit action=%s resource=%s:%s actor_role=%s patient_ref=%s details=%s",
        action,
        resource_type,
        resource_id,
        entry.actor_role,
        patient_ref or "none",
        safe_details,
    )
    return entry
