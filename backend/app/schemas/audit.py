"""Audit log response schemas."""

from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict


class AuditLogOut(BaseModel):
    """Single immutable audit log entry."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    actor_id: Optional[int]
    actor_role: str
    action: str
    resource_type: str
    resource_id: str
    patient_ref: Optional[str]
    details_json: Dict[str, Any]
    created_at: datetime


class AuditLogPage(BaseModel):
    """Paginated list of audit log entries."""

    items: List[AuditLogOut]
    total: int
    limit: int
    offset: int
