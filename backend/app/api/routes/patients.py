"""Patient and clinical visit management API routes."""

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.logging import anonymize_patient_ref
from app.models.base import utcnow
from app.models.patient import Patient, Visit
from app.models.user import User
from app.schemas.patient import (
    PatientCreate,
    PatientDetailOut,
    PatientOut,
    PatientUpdate,
    VisitCreate,
    VisitOut,
)
from app.services.audit_service import record_audit_event

router = APIRouter(prefix="/patients", tags=["patients"])


def _next_patient_code(db: Session) -> str:
    max_id = db.scalar(select(func.coalesce(func.max(Patient.id), 0)))
    return f"PT-{1001 + int(max_id)}"


@router.get("", response_model=List[PatientOut])
def list_patients(
    q: Optional[str] = Query(None, description="Search by patient code, name, or MRN"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> List[PatientOut]:
    """List patients with optional search filter."""
    stmt = select(Patient).order_by(Patient.created_at.desc())
    if q:
        term = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Patient.full_name.ilike(term),
                Patient.patient_code.ilike(term),
                Patient.mrn.ilike(term),
            )
        )
    patients = db.scalars(stmt.offset(offset).limit(limit)).all()
    return [PatientOut.model_validate(p) for p in patients]


@router.post("", response_model=PatientOut, status_code=status.HTTP_201_CREATED)
def create_patient(
    payload: PatientCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> PatientOut:
    """Register a new patient record."""
    normalized_mrn = payload.mrn.strip().upper()
    existing = db.scalar(select(Patient).where(Patient.mrn == normalized_mrn))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A patient with this MRN already exists",
        )

    patient = Patient(
        patient_code=_next_patient_code(db),
        mrn=normalized_mrn,
        mrn_hash=anonymize_patient_ref(normalized_mrn),
        full_name=payload.full_name.strip(),
        date_of_birth=payload.date_of_birth,
        sex=payload.sex,
        clinical_notes=payload.clinical_notes,
        created_by_id=current_user.id,
    )
    db.add(patient)
    db.commit()
    db.refresh(patient)

    record_audit_event(
        db,
        action="PATIENT_REGISTERED",
        resource_type="patient",
        resource_id=patient.id,
        actor=current_user,
        patient_ref=patient.mrn_hash,
        details={"patient_code": patient.patient_code, "sex": patient.sex},
    )
    return PatientOut.model_validate(patient)


@router.get("/{patient_id}", response_model=PatientDetailOut)
def get_patient(
    patient_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> PatientDetailOut:
    """Fetch a patient profile along with visit history."""
    stmt = (
        select(Patient)
        .options(selectinload(Patient.visits))
        .where(Patient.id == patient_id)
    )
    patient = db.scalar(stmt)
    if patient is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found")
    return PatientDetailOut.model_validate(patient)


@router.patch("/{patient_id}", response_model=PatientOut)
def update_patient(
    patient_id: int,
    payload: PatientUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> PatientOut:
    """Update patient demographics or clinical notes."""
    patient = db.get(Patient, patient_id)
    if patient is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found")

    updated_fields = []
    if payload.full_name is not None:
        patient.full_name = payload.full_name.strip()
        updated_fields.append("full_name")
    if payload.sex is not None:
        patient.sex = payload.sex
        updated_fields.append("sex")
    if payload.clinical_notes is not None:
        patient.clinical_notes = payload.clinical_notes
        updated_fields.append("clinical_notes")

    db.commit()
    db.refresh(patient)

    record_audit_event(
        db,
        action="PATIENT_UPDATED",
        resource_type="patient",
        resource_id=patient.id,
        actor=current_user,
        patient_ref=patient.mrn_hash,
        details={"updated_fields": updated_fields},
    )
    return PatientOut.model_validate(patient)


@router.post("/{patient_id}/visits", response_model=VisitOut, status_code=status.HTTP_201_CREATED)
def create_visit(
    patient_id: int,
    payload: VisitCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> VisitOut:
    """Record a new clinical visit for a patient."""
    patient = db.get(Patient, patient_id)
    if patient is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found")

    visit = Visit(
        patient_id=patient.id,
        visit_date=payload.visit_date or utcnow(),
        reason_for_visit=payload.reason_for_visit.strip(),
        clinical_history=payload.clinical_history,
        attending_physician_id=payload.attending_physician_id or current_user.id,
    )
    db.add(visit)
    db.commit()
    db.refresh(visit)

    record_audit_event(
        db,
        action="VISIT_CREATED",
        resource_type="visit",
        resource_id=visit.id,
        actor=current_user,
        patient_ref=patient.mrn_hash,
        details={"patient_code": patient.patient_code},
    )
    return VisitOut.model_validate(visit)


@router.get("/{patient_id}/visits", response_model=List[VisitOut])
def list_visits(
    patient_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> List[VisitOut]:
    """List chronological visits for a patient."""
    patient = db.get(Patient, patient_id)
    if patient is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found")

    visits = db.scalars(
        select(Visit).where(Visit.patient_id == patient_id).order_by(Visit.visit_date.desc())
    ).all()
    return [VisitOut.model_validate(v) for v in visits]
