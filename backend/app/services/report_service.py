"""Clinical radiology report generation (LLM API + Jinja2 fallback), editing, and approval."""

import json
from datetime import date
from pathlib import Path
from typing import Any, Dict, List, Optional

import httpx
from jinja2 import Environment, FileSystemLoader, select_autoescape
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import CLINICAL_DISCLAIMER, get_settings
from app.core.logging import logger
from app.ml.labels import ABNORMALITY_LABELS
from app.models.base import utcnow
from app.models.patient import Patient, Visit
from app.models.report import Report
from app.models.study import Study
from app.models.user import User
from app.schemas.report import ReportUpdateRequest
from app.services.audit_service import record_audit_event
from app.services.progression_service import get_patient_progression

_TEMPLATE_DIR = Path(__file__).resolve().parents[1] / "templates"
_JINJA_ENV = Environment(
    loader=FileSystemLoader(str(_TEMPLATE_DIR)),
    autoescape=select_autoescape(enabled_extensions=()),
)

_SEX_LABELS = {"M": "male", "F": "female", "O": "patient"}


def _compute_age(dob: date) -> int:
    today = date.today()
    return today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))


def _render_template_sections(context: Dict[str, Any]) -> Dict[str, str]:
    template = _JINJA_ENV.get_template("clinical_report.j2")
    rendered = template.render(**context)
    return json.loads(rendered)


def _call_llm_for_sections(context: Dict[str, Any]) -> Optional[Dict[str, str]]:
    """Call configured OpenAI-compatible LLM endpoint using anonymized clinical context only."""
    settings = get_settings()
    if not settings.llm_api_key.strip():
        return None

    system_prompt = (
        "You are a clinical radiology assistant. Generate a structured chest X-ray report "
        "as strict JSON with exactly five string keys: technique, clinical_history, findings, "
        "impression, recommendations. Base findings strictly on the supplied AI probabilities, "
        "prior interval comparison, and clinical context. Do not invent patient identifiers."
    )
    user_prompt = json.dumps(
        {
            "age_years": context["age_years"],
            "sex": context["sex_label"],
            "view_position": context["view_position"],
            "modality": context["modality"],
            "reason_for_visit": context["reason_for_visit"],
            "clinical_history": context["clinical_history"],
            "additional_context": context["additional_context"],
            "predictions": context["predictions"],
            "primary_finding": context["primary_finding"],
            "change_since_last_visit": context["change_since_last_visit"],
        }
    )

    try:
        endpoint = f"{settings.llm_base_url.rstrip('/')}/chat/completions"
        response = httpx.post(
            endpoint,
            headers={
                "Authorization": f"Bearer {settings.llm_api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": settings.llm_model,
                "temperature": 0.2,
                "response_format": {"type": "json_object"},
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
            },
            timeout=settings.llm_timeout_seconds,
        )
        response.raise_for_status()
        content = response.json()["choices"][0]["message"]["content"]
        parsed = json.loads(content)
        required = ("technique", "clinical_history", "findings", "impression", "recommendations")
        if all(isinstance(parsed.get(k), str) and parsed[k].strip() for k in required):
            return {k: parsed[k].strip() for k in required}
    except Exception as exc:
        logger.warning("LLM report generation failed (%s); falling back to Jinja2 template", exc)
    return None


def generate_report_for_study(
    db: Session,
    *,
    study: Study,
    actor: User,
    additional_context: Optional[str] = None,
    force_regenerate: bool = False,
) -> Report:
    """Generate (or regenerate) a draft structured clinical report for a chest X-ray study."""
    existing = db.scalar(select(Report).where(Report.study_id == study.id))
    if existing is not None and not force_regenerate:
        return existing

    patient = db.get(Patient, study.patient_id)
    visit = db.get(Visit, study.visit_id)
    if patient is None or visit is None:
        raise ValueError("Study is missing linked patient or visit record")

    settings = get_settings()
    progression = get_patient_progression(db, patient, up_to_study_id=study.id)
    change_summary = (
        progression.summary
        if len(progression.timeline) >= 2
        else "Baseline chest radiograph; no prior study available for comparison."
    )

    predictions = study.predictions_json or {}
    elevated: List[tuple[str, float]] = sorted(
        (
            (lbl, float(predictions.get(lbl, 0.0)))
            for lbl in ABNORMALITY_LABELS
            if float(predictions.get(lbl, 0.0)) >= settings.prediction_threshold
        ),
        key=lambda item: item[1],
        reverse=True,
    )

    elevated_summary = ", ".join(f"{lbl} ({prob:.0%})" for lbl, prob in elevated)
    secondary = elevated[1:] if len(elevated) > 1 else []
    secondary_summary = (
        ", ".join(f"{lbl} ({prob:.0%})" for lbl, prob in secondary)
        if secondary
        else "none"
    )

    context: Dict[str, Any] = {
        "age_years": _compute_age(patient.date_of_birth),
        "sex_label": _SEX_LABELS.get(patient.sex, "patient"),
        "view_position": study.view_position,
        "modality": study.modality,
        "model_version": study.model_version,
        "reason_for_visit": visit.reason_for_visit,
        "clinical_history": visit.clinical_history or patient.clinical_notes or "",
        "additional_context": additional_context or "",
        "predictions": predictions,
        "primary_finding": study.primary_finding,
        "primary_conf_pct": round(study.primary_confidence * 100, 1),
        "no_finding_pct": round(float(predictions.get("No Finding", 0.0)) * 100, 1),
        "threshold_pct": round(settings.prediction_threshold * 100),
        "elevated_findings": elevated,
        "elevated_summary": elevated_summary,
        "secondary_summary": secondary_summary,
        "change_since_last_visit": change_summary,
        "disclaimer": CLINICAL_DISCLAIMER,
    }

    llm_sections = _call_llm_for_sections(context)
    if llm_sections is not None:
        sections = llm_sections
        mode = "llm"
    else:
        sections = _render_template_sections(context)
        mode = "template"

    if existing is None:
        report = Report(
            study_id=study.id,
            author_id=actor.id,
            status="draft",
            technique=sections["technique"],
            clinical_history=sections["clinical_history"],
            findings=sections["findings"],
            impression=sections["impression"],
            recommendations=sections["recommendations"],
            change_since_last_visit=change_summary,
            generation_mode=mode,
            version=1,
        )
        db.add(report)
    else:
        report = existing
        report.status = "draft"
        report.approved_by_id = None
        report.approved_at = None
        report.technique = sections["technique"]
        report.clinical_history = sections["clinical_history"]
        report.findings = sections["findings"]
        report.impression = sections["impression"]
        report.recommendations = sections["recommendations"]
        report.change_since_last_visit = change_summary
        report.generation_mode = mode
        report.version += 1

    db.commit()
    db.refresh(report)

    record_audit_event(
        db,
        action="REPORT_GENERATED",
        resource_type="report",
        resource_id=report.id,
        actor=actor,
        patient_ref=patient.mrn_hash,
        details={
            "study_id": study.id,
            "generation_mode": mode,
            "version": report.version,
        },
    )
    return report


def update_report_content(
    db: Session,
    *,
    report: Report,
    payload: ReportUpdateRequest,
    actor: User,
) -> Report:
    """Edit structured report sections. Editing an approved report returns it to draft."""
    edited_fields: List[str] = []
    for field in (
        "technique",
        "clinical_history",
        "findings",
        "impression",
        "recommendations",
        "change_since_last_visit",
    ):
        val = getattr(payload, field)
        if val is not None and val != getattr(report, field):
            setattr(report, field, val)
            edited_fields.append(field)

    if edited_fields:
        if report.status == "approved":
            report.status = "draft"
            report.approved_by_id = None
            report.approved_at = None
        report.version += 1
        db.commit()
        db.refresh(report)

        study = db.get(Study, report.study_id)
        patient = db.get(Patient, study.patient_id) if study else None
        record_audit_event(
            db,
            action="REPORT_EDITED",
            resource_type="report",
            resource_id=report.id,
            actor=actor,
            patient_ref=patient.mrn_hash if patient else None,
            details={"edited_fields": edited_fields, "version": report.version},
        )
    return report


def approve_report(db: Session, *, report: Report, actor: User) -> Report:
    """Finalize and sign off a radiology report."""
    report.status = "approved"
    report.approved_by_id = actor.id
    report.approved_at = utcnow()
    db.commit()
    db.refresh(report)

    study = db.get(Study, report.study_id)
    patient = db.get(Patient, study.patient_id) if study else None
    record_audit_event(
        db,
        action="REPORT_APPROVED",
        resource_type="report",
        resource_id=report.id,
        actor=actor,
        patient_ref=patient.mrn_hash if patient else None,
        details={"study_id": report.study_id, "version": report.version},
    )
    return report
