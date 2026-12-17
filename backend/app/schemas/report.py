"""Structured clinical report and progression tracking schemas."""

from datetime import datetime
from typing import Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field


class ReportGenerateRequest(BaseModel):
    """Request to generate an AI-assisted structured clinical report."""

    study_id: int
    additional_context: Optional[str] = Field(None, max_length=2000)
    force_regenerate: bool = False


class ReportUpdateRequest(BaseModel):
    """Editable fields of a draft or revised clinical report."""

    technique: Optional[str] = None
    clinical_history: Optional[str] = None
    findings: Optional[str] = None
    impression: Optional[str] = None
    recommendations: Optional[str] = None
    change_since_last_visit: Optional[str] = None


class ReportOut(BaseModel):
    """Structured clinical report response."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    study_id: int
    author_id: int
    approved_by_id: Optional[int]
    status: str
    technique: str
    clinical_history: str
    findings: str
    impression: str
    recommendations: str
    change_since_last_visit: Optional[str]
    generation_mode: str
    version: int
    approved_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime


class PathologyDelta(BaseModel):
    """Confidence change for one pathology between prior and current visits."""

    label: str
    prior_probability: float
    current_probability: float
    delta: float
    trend: str


class ProgressionPoint(BaseModel):
    """Single chronological study point on a patient's progression timeline."""

    study_id: int
    visit_id: int
    date: datetime
    primary_finding: str
    primary_confidence: float
    predictions: Dict[str, float]


class ProgressionResponse(BaseModel):
    """Patient longitudinal progression timeline and latest delta summary."""

    patient_id: int
    patient_code: str
    timeline: List[ProgressionPoint]
    deltas: List[PathologyDelta]
    summary: str
