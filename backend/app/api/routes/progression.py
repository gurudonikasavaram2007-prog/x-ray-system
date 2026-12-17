"""Patient longitudinal disease progression endpoints."""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.patient import Patient
from app.models.user import User
from app.schemas.report import ProgressionResponse
from app.services.progression_service import get_patient_progression

router = APIRouter(prefix="/patients", tags=["progression"])


@router.get("/{patient_id}/progression", response_model=ProgressionResponse)
def get_progression(
    patient_id: int,
    up_to_study_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> ProgressionResponse:
    """Return longitudinal AI findings timeline and 'change since last visit' delta summary."""
    patient = db.get(Patient, patient_id)
    if patient is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found")
    return get_patient_progression(db, patient, up_to_study_id=up_to_study_id)
