"""Service orchestrating X-ray preprocessing, DenseNet121 inference, and Grad-CAM storage."""

import uuid
from typing import Dict

import cv2
import numpy as np
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.ml.gradcam import GradCAMGenerator
from app.ml.labels import ABNORMALITY_LABELS, summarize_primary_finding
from app.ml.model import get_classifier
from app.ml.preprocess import preprocess_xray
from app.models.patient import Patient, Visit
from app.models.study import Study
from app.models.user import User
from app.services.audit_service import record_audit_event
from app.services.storage import resolve_storage_path, save_study_bytes


def run_study_analysis(
    db: Session,
    *,
    patient: Patient,
    visit: Visit,
    uploaded_by: User,
    filename: str,
    raw_bytes: bytes,
    view_position: str = "PA",
) -> Study:
    """Preprocess an uploaded CXR, run DenseNet121 + Grad-CAM, persist Study & AuditLog."""
    settings = get_settings()
    pre = preprocess_xray(raw_bytes, filename=filename, default_view_position=view_position)

    classifier = get_classifier()
    predictions = classifier.predict(pre.clahe_gray_224)
    primary_finding, primary_confidence = summarize_primary_finding(
        predictions, threshold=settings.prediction_threshold
    )

    study_key = f"p{patient.id}_v{visit.id}_{uuid.uuid4().hex[:10]}"
    orig_rel = save_study_bytes(study_key, "original.png", pre.original_png_bytes)
    clahe_rel = save_study_bytes(study_key, "processed_clahe.png", pre.clahe_png_bytes)

    # Generate Grad-CAM overlays for the top 3 predicted abnormalities plus primary finding
    top_targets = [
        lbl
        for lbl, _ in sorted(
            ((k, predictions[k]) for k in ABNORMALITY_LABELS),
            key=lambda item: item[1],
            reverse=True,
        )[:3]
    ]
    if primary_finding not in top_targets:
        top_targets.append(primary_finding)

    gradcam = GradCAMGenerator(classifier)
    heatmaps: Dict[str, str] = {}
    for label in top_targets:
        overlay_bytes = gradcam.render_overlay_png(pre.clahe_gray_224, label=label)
        safe_lbl = label.lower().replace("/", "_").replace(" ", "_")
        heatmaps[label] = save_study_bytes(study_key, f"gradcam_{safe_lbl}.png", overlay_bytes)

    study = Study(
        patient_id=patient.id,
        visit_id=visit.id,
        uploaded_by_id=uploaded_by.id,
        modality=pre.modality,
        view_position=pre.view_position,
        original_filename=filename,
        original_path=orig_rel,
        processed_path=clahe_rel,
        predictions_json=predictions,
        heatmaps_json=heatmaps,
        dicom_metadata_json=pre.dicom_metadata,
        primary_finding=primary_finding,
        primary_confidence=primary_confidence,
        model_version=classifier.backend_name,
    )
    db.add(study)
    db.commit()
    db.refresh(study)

    record_audit_event(
        db,
        action="STUDY_ANALYZED",
        resource_type="study",
        resource_id=study.id,
        actor=uploaded_by,
        patient_ref=patient.mrn_hash,
        details={
            "modality": study.modality,
            "primary_finding": study.primary_finding,
            "primary_confidence": study.primary_confidence,
            "model_version": study.model_version,
        },
    )
    return study


def ensure_heatmap_for_label(db: Session, study: Study, label: str, actor: User) -> str:
    """Return existing Grad-CAM heatmap path for `label`, or generate and cache it on demand."""
    if label in study.heatmaps_json:
        return study.heatmaps_json[label]

    clahe_path = resolve_storage_path(study.processed_path)
    clahe_img = cv2.imread(str(clahe_path), cv2.IMREAD_GRAYSCALE)
    if clahe_img is None:
        raise RuntimeError("Failed to read processed CLAHE image from storage")

    clahe_224 = cv2.resize(clahe_img, (224, 224), interpolation=cv2.INTER_AREA)
    classifier = get_classifier()
    overlay_bytes = GradCAMGenerator(classifier).render_overlay_png(clahe_224, label=label)

    study_dir_key = clahe_path.parent.name
    safe_lbl = label.lower().replace("/", "_").replace(" ", "_")
    rel_path = save_study_bytes(study_dir_key, f"gradcam_{safe_lbl}.png", overlay_bytes)

    updated = dict(study.heatmaps_json)
    updated[label] = rel_path
    study.heatmaps_json = updated
    db.commit()
    db.refresh(study)

    patient = db.get(Patient, study.patient_id)
    record_audit_event(
        db,
        action="GRADCAM_GENERATED",
        resource_type="study",
        resource_id=study.id,
        actor=actor,
        patient_ref=patient.mrn_hash if patient else None,
        details={"label": label},
    )
    return rel_path
