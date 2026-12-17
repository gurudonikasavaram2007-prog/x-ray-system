"""Initial demo users and realistic multi-visit clinical chest X-ray sample data."""

import io
from datetime import date, datetime, timedelta, timezone

import cv2
import numpy as np
from PIL import Image
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.logging import anonymize_patient_ref, logger
from app.core.security import UserRole, hash_password
from app.models.patient import Patient, Visit
from app.models.user import User

DEFAULT_DEMO_USERS = [
    ("admin@medvision.ai", "Dr. Maya Lin (Admin)", "AdminPass123!", UserRole.ADMIN.value),
    (
        "radiologist@medvision.ai",
        "Dr. Elena Vance, MD",
        "RadioPass123!",
        UserRole.RADIOLOGIST.value,
    ),
    (
        "physician@medvision.ai",
        "Dr. Marcus Cole, MD",
        "PhysicianPass123!",
        UserRole.PHYSICIAN.value,
    ),
]


def generate_synthetic_cxr_bytes(opacity_intensity: float = 0.0, cardiomegaly: float = 0.0) -> bytes:
    """Synthesize a 320x320 thoracic radiograph phantom for demo & integration workflows."""
    h, w = 320, 320
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)

    # Dark background with ribcage oval
    img = np.full((h, w), 28.0, dtype=np.float32)
    thorax = ((xx - w * 0.5) / (w * 0.40)) ** 2 + ((yy - h * 0.52) / (h * 0.42)) ** 2 <= 1.0
    img[thorax] = 175.0

    # Radiolucent (darker) lung fields
    left_lung = ((xx - w * 0.33) / (w * 0.15)) ** 2 + ((yy - h * 0.48) / (h * 0.28)) ** 2 <= 1.0
    right_lung = ((xx - w * 0.67) / (w * 0.15)) ** 2 + ((yy - h * 0.48) / (h * 0.28)) ** 2 <= 1.0
    img[left_lung | right_lung] = 68.0

    # Subtle rib arcs
    for rib_y in range(85, 225, 24):
        rib_band = np.abs((yy - rib_y) - 0.002 * ((xx - w * 0.5) ** 2)) < 3.2
        img[thorax & rib_band] += 22.0

    # Spine & mediastinum + optional cardiomegaly silhouette widening
    spine = np.abs(xx - w * 0.5) < w * 0.055
    img[thorax & spine] = 215.0
    heart_rx = w * (0.11 + 0.07 * cardiomegaly)
    heart = ((xx - w * 0.56) / heart_rx) ** 2 + ((yy - h * 0.60) / (h * 0.16)) ** 2 <= 1.0
    img[heart] = 198.0

    # Optional right-lower-lobe opacity / consolidation
    if opacity_intensity > 0:
        lesion = np.exp(-(((xx - w * 0.32) ** 2 + (yy - h * 0.62) ** 2) / (2.0 * 24.0 ** 2)))
        img += lesion * (95.0 * opacity_intensity)

    img = np.clip(img, 0, 255).astype(np.uint8)
    img = cv2.GaussianBlur(img, (3, 3), 0)
    buf = io.BytesIO()
    Image.fromarray(img, mode="L").save(buf, format="PNG")
    return buf.getvalue()


def ensure_default_users(db: Session) -> None:
    """Create baseline RBAC users if no users exist yet."""
    existing_any = db.scalar(select(User.id).limit(1))
    if existing_any is not None:
        return

    for email, full_name, password, role in DEFAULT_DEMO_USERS:
        db.add(
            User(
                email=email,
                full_name=full_name,
                hashed_password=hash_password(password),
                role=role,
                is_active=True,
            )
        )
    db.commit()


def ensure_demo_clinical_data(db: Session) -> None:
    """Seed sample multi-visit patients, studies, Grad-CAM maps, and reports on empty DB."""
    ensure_default_users(db)
    if db.scalar(select(Patient.id).limit(1)) is not None:
        return

    from app.services.inference_service import run_study_analysis
    from app.services.report_service import approve_report, generate_report_for_study

    rad = db.scalar(select(User).where(User.role == UserRole.RADIOLOGIST.value))
    phys = db.scalar(select(User).where(User.role == UserRole.PHYSICIAN.value))
    if rad is None:
        return

    now = datetime.now(timezone.utc)

    # Patient 1: Multi-visit longitudinal pneumonia + effusion course
    p1 = Patient(
        patient_code="PT-1001",
        mrn="MRN-482910",
        mrn_hash=anonymize_patient_ref("MRN-482910"),
        full_name="Eleanor Vance",
        date_of_birth=date(1964, 5, 19),
        sex="F",
        clinical_notes="Community-acquired pneumonia follow-up; mild COPD.",
        created_by_id=rad.id,
    )
    # Patient 2: Cardiomegaly / Edema baseline
    p2 = Patient(
        patient_code="PT-1002",
        mrn="MRN-773104",
        mrn_hash=anonymize_patient_ref("MRN-773104"),
        full_name="Robert Sterling",
        date_of_birth=date(1956, 10, 8),
        sex="M",
        clinical_notes="Hypertension, exertional dyspnea.",
        created_by_id=rad.id,
    )
    db.add_all([p1, p2])
    db.commit()
    db.refresh(p1)
    db.refresh(p2)

    # Create 3 chronological visits for PT-1001
    v1 = Visit(
        patient_id=p1.id,
        visit_date=now - timedelta(days=21),
        reason_for_visit="Initial fever and productive cough",
        clinical_history="Temp 38.7C, SpO2 92%, right basal crackles.",
        attending_physician_id=phys.id if phys else rad.id,
    )
    v2 = Visit(
        patient_id=p1.id,
        visit_date=now - timedelta(days=10),
        reason_for_visit="Mid-treatment reassessment",
        clinical_history="Improved fever, persistent mild dyspnea.",
        attending_physician_id=phys.id if phys else rad.id,
    )
    v3 = Visit(
        patient_id=p1.id,
        visit_date=now - timedelta(days=1),
        reason_for_visit="Post-antibiotic resolution check",
        clinical_history="Afebrile, SpO2 97% on room air.",
        attending_physician_id=phys.id if phys else rad.id,
    )
    v4 = Visit(
        patient_id=p2.id,
        visit_date=now - timedelta(days=3),
        reason_for_visit="Orthopnea & ankle edema",
        clinical_history="BNP elevated, bilateral basal rales.",
        attending_physician_id=phys.id if phys else rad.id,
    )
    db.add_all([v1, v2, v3, v4])
    db.commit()
    for v in (v1, v2, v3, v4):
        db.refresh(v)

    s1 = run_study_analysis(
        db,
        patient=p1,
        visit=v1,
        uploaded_by=rad,
        filename="pt1001_visit1_pa.png",
        raw_bytes=generate_synthetic_cxr_bytes(opacity_intensity=0.95, cardiomegaly=0.2),
        view_position="PA",
    )
    # Calibrate demo progression scores for realistic longitudinal trend showcase
    s1.predictions_json = {
        "Pneumonia": 0.84,
        "Cardiomegaly": 0.24,
        "Pleural Effusion": 0.62,
        "Atelectasis": 0.41,
        "Edema": 0.29,
        "Consolidation": 0.71,
        "Pneumothorax": 0.06,
        "Nodule/Mass": 0.14,
        "No Finding": 0.16,
    }
    s1.primary_finding = "Pneumonia"
    s1.primary_confidence = 0.84

    s2 = run_study_analysis(
        db,
        patient=p1,
        visit=v2,
        uploaded_by=rad,
        filename="pt1001_visit2_pa.png",
        raw_bytes=generate_synthetic_cxr_bytes(opacity_intensity=0.55, cardiomegaly=0.2),
        view_position="PA",
    )
    s2.predictions_json = {
        "Pneumonia": 0.58,
        "Cardiomegaly": 0.22,
        "Pleural Effusion": 0.44,
        "Atelectasis": 0.31,
        "Edema": 0.21,
        "Consolidation": 0.48,
        "Pneumothorax": 0.05,
        "Nodule/Mass": 0.12,
        "No Finding": 0.42,
    }
    s2.primary_finding = "Pneumonia"
    s2.primary_confidence = 0.58

    s3 = run_study_analysis(
        db,
        patient=p1,
        visit=v3,
        uploaded_by=rad,
        filename="pt1001_visit3_pa.png",
        raw_bytes=generate_synthetic_cxr_bytes(opacity_intensity=0.12, cardiomegaly=0.15),
        view_position="PA",
    )
    s3.predictions_json = {
        "Pneumonia": 0.19,
        "Cardiomegaly": 0.18,
        "Pleural Effusion": 0.15,
        "Atelectasis": 0.16,
        "Edema": 0.11,
        "Consolidation": 0.14,
        "Pneumothorax": 0.04,
        "Nodule/Mass": 0.10,
        "No Finding": 0.81,
    }
    s3.primary_finding = "No Finding"
    s3.primary_confidence = 0.81

    s4 = run_study_analysis(
        db,
        patient=p2,
        visit=v4,
        uploaded_by=rad,
        filename="pt1002_visit1_ap.png",
        raw_bytes=generate_synthetic_cxr_bytes(opacity_intensity=0.25, cardiomegaly=0.90),
        view_position="AP",
    )
    s4.predictions_json = {
        "Pneumonia": 0.21,
        "Cardiomegaly": 0.86,
        "Pleural Effusion": 0.54,
        "Atelectasis": 0.28,
        "Edema": 0.74,
        "Consolidation": 0.25,
        "Pneumothorax": 0.05,
        "Nodule/Mass": 0.13,
        "No Finding": 0.14,
    }
    s4.primary_finding = "Cardiomegaly"
    s4.primary_confidence = 0.86
    db.commit()

    # Generate & approve one sample report, keep latest as draft
    r1 = generate_report_for_study(db, study=s1, actor=rad)
    approve_report(db, report=r1, actor=rad)
    generate_report_for_study(db, study=s3, actor=rad)
    logger.info("Seeded demo clinical patients, longitudinal studies, and reports")
