"""Structured radiology report generation, editing, approval, and PDF export endpoints."""

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_roles
from app.core.database import get_db
from app.core.security import UserRole
from app.models.patient import Patient
from app.models.report import Report
from app.models.study import Study
from app.models.user import User
from app.schemas.report import (
    ReportGenerateRequest,
    ReportOut,
    ReportUpdateRequest,
)
from app.services.audit_service import record_audit_event
from app.services.pdf_service import build_report_pdf
from app.services.report_service import (
    approve_report,
    generate_report_for_study,
    update_report_content,
)

router = APIRouter(prefix="/reports", tags=["reports"])


@router.post("/generate", response_model=ReportOut, status_code=status.HTTP_201_CREATED)
def generate_report(
    payload: ReportGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.RADIOLOGIST)),
) -> ReportOut:
    """Generate an AI-assisted structured radiology report draft for a study."""
    study = db.get(Study, payload.study_id)
    if study is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Study not found")

    report = generate_report_for_study(
        db,
        study=study,
        actor=current_user,
        additional_context=payload.additional_context,
        force_regenerate=payload.force_regenerate,
    )
    return ReportOut.model_validate(report)


@router.get("/study/{study_id}", response_model=ReportOut)
def get_report_by_study(
    study_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> ReportOut:
    """Fetch the structured clinical report associated with a study."""
    report = db.scalar(select(Report).where(Report.study_id == study_id))
    if report is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")
    return ReportOut.model_validate(report)


@router.get("/{report_id}", response_model=ReportOut)
def get_report(
    report_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> ReportOut:
    """Fetch a structured clinical report by ID."""
    report = db.get(Report, report_id)
    if report is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")
    return ReportOut.model_validate(report)


@router.patch("/{report_id}", response_model=ReportOut)
def edit_report(
    report_id: int,
    payload: ReportUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.RADIOLOGIST)),
) -> ReportOut:
    """Edit structured report sections before final approval."""
    report = db.get(Report, report_id)
    if report is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")

    updated = update_report_content(db, report=report, payload=payload, actor=current_user)
    return ReportOut.model_validate(updated)


@router.post("/{report_id}/approve", response_model=ReportOut)
def finalize_report(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.RADIOLOGIST)),
) -> ReportOut:
    """Approve and finalize a structured clinical report (Radiologist / Admin only)."""
    report = db.get(Report, report_id)
    if report is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")

    approved = approve_report(db, report=report, actor=current_user)
    return ReportOut.model_validate(approved)


@router.get("/{report_id}/pdf")
def export_report_pdf(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    """Export a structured clinical report (with X-ray, Grad-CAM, and disclaimer) as PDF."""
    report = db.get(Report, report_id)
    if report is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")

    study = db.get(Study, report.study_id)
    patient = db.get(Patient, study.patient_id) if study else None
    if study is None or patient is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Study or patient missing")

    author = db.get(User, report.author_id)
    approver = db.get(User, report.approved_by_id) if report.approved_by_id else None
    pdf_bytes = build_report_pdf(
        report=report,
        study=study,
        patient=patient,
        author=author,
        approver=approver,
    )

    record_audit_event(
        db,
        action="REPORT_PDF_EXPORTED",
        resource_type="report",
        resource_id=report.id,
        actor=current_user,
        patient_ref=patient.mrn_hash,
        details={"study_id": study.id, "status": report.status},
    )
    filename = f"medvision_report_{patient.patient_code}_study_{study.id}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
