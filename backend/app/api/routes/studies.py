"""Chest X-ray study upload, inference, image streaming, and Grad-CAM endpoints."""

from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_roles
from app.core.config import PATHOLOGY_LABELS
from app.core.database import get_db
from app.core.security import UserRole
from app.models.patient import Patient, Visit
from app.models.study import Study
from app.models.user import User
from app.schemas.study import StudyOut
from app.services.inference_service import ensure_heatmap_for_label, run_study_analysis
from app.services.storage import resolve_storage_path

router = APIRouter(prefix="/studies", tags=["studies"])
MAX_UPLOAD_BYTES = 25 * 1024 * 1024  # 25 MB limit for DICOM/PNG/JPG uploads


@router.post("/upload", response_model=StudyOut, status_code=status.HTTP_201_CREATED)
async def upload_and_analyze_xray(
    patient_id: int = Form(...),
    visit_id: int = Form(...),
    view_position: str = Form("PA"),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.RADIOLOGIST)),
) -> StudyOut:
    """Upload a DICOM/PNG/JPG chest X-ray, run DenseNet121 inference and Grad-CAM."""
    patient = db.get(Patient, patient_id)
    if patient is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found")

    visit = db.get(Visit, visit_id)
    if visit is None or visit.patient_id != patient.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Visit not found for this patient",
        )

    raw_bytes = await file.read()
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="Uploaded file exceeds 25 MB maximum size limit",
        )
    try:
        study = run_study_analysis(
            db,
            patient=patient,
            visit=visit,
            uploaded_by=current_user,
            filename=file.filename or "upload.png",
            raw_bytes=raw_bytes,
            view_position=view_position,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return StudyOut.model_validate(study)


@router.get("", response_model=List[StudyOut])
def list_studies(
    patient_id: Optional[int] = Query(None),
    visit_id: Optional[int] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> List[StudyOut]:
    """List analyzed studies optionally filtered by patient or visit."""
    stmt = select(Study).order_by(Study.created_at.desc())
    if patient_id is not None:
        stmt = stmt.where(Study.patient_id == patient_id)
    if visit_id is not None:
        stmt = stmt.where(Study.visit_id == visit_id)
    studies = db.scalars(stmt.limit(limit)).all()
    return [StudyOut.model_validate(s) for s in studies]


@router.get("/{study_id}", response_model=StudyOut)
def get_study(
    study_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> StudyOut:
    """Retrieve a single chest X-ray study and its AI predictions."""
    study = db.get(Study, study_id)
    if study is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Study not found")
    return StudyOut.model_validate(study)


@router.get("/{study_id}/image/{kind}")
def get_study_image(
    study_id: int,
    kind: Literal["original", "processed", "heatmap"],
    label: Optional[str] = Query(None, description="Pathology label when kind=heatmap"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    """Stream original, CLAHE-processed, or Grad-CAM heatmap PNG for an authorized user."""
    study = db.get(Study, study_id)
    if study is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Study not found")

    if kind == "original":
        rel_path = study.original_path
    elif kind == "processed":
        rel_path = study.processed_path
    else:
        target_label = label or study.primary_finding
        if target_label not in PATHOLOGY_LABELS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unknown pathology label '{target_label}'",
            )
        rel_path = ensure_heatmap_for_label(db, study, target_label, actor=current_user)

    try:
        file_path = resolve_storage_path(rel_path)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    return Response(content=file_path.read_bytes(), media_type="image/png")
