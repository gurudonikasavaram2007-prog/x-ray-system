"""Patient and clinical visit schemas."""

from datetime import date, datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class VisitCreate(BaseModel):
    """Create a new clinical visit for an existing patient."""

    visit_date: Optional[datetime] = None
    reason_for_visit: str = Field(..., min_length=2, max_length=255)
    clinical_history: Optional[str] = Field(None, max_length=2000)
    attending_physician_id: Optional[int] = None


class VisitOut(BaseModel):
    """Visit response schema."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    visit_date: datetime
    reason_for_visit: str
    clinical_history: Optional[str]
    attending_physician_id: Optional[int]
    created_at: datetime


class PatientCreate(BaseModel):
    """Register a new patient."""

    mrn: str = Field(..., min_length=3, max_length=64)
    full_name: str = Field(..., min_length=2, max_length=255)
    date_of_birth: date
    sex: Literal["M", "F", "O"]
    clinical_notes: Optional[str] = Field(None, max_length=4000)


class PatientUpdate(BaseModel):
    """Update patient demographics or clinical notes."""

    full_name: Optional[str] = Field(None, min_length=2, max_length=255)
    sex: Optional[Literal["M", "F", "O"]] = None
    clinical_notes: Optional[str] = Field(None, max_length=4000)


class PatientOut(BaseModel):
    """Patient response schema including anonymized log reference."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_code: str
    mrn: str
    mrn_hash: str
    full_name: str
    date_of_birth: date
    sex: str
    clinical_notes: Optional[str]
    created_at: datetime
    updated_at: datetime


class PatientDetailOut(PatientOut):
    """Patient detail including chronological visit list."""

    visits: List[VisitOut] = Field(default_factory=list)
