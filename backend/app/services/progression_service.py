"""Disease progression tracking and 'Change Since Last Visit' delta calculation."""

from datetime import datetime
from typing import Dict, List, Optional, Tuple

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import PATHOLOGY_LABELS
from app.models.patient import Patient, Visit
from app.models.study import Study
from app.schemas.report import PathologyDelta, ProgressionPoint, ProgressionResponse


def _classify_trend(label: str, delta: float, threshold: float = 0.08) -> str:
    if abs(delta) < threshold:
        return "stable"
    if label == "No Finding":
        return "improved" if delta > 0 else "worsened"
    return "worsened" if delta > 0 else "improved"


def compute_study_deltas(
    prior_predictions: Dict[str, float],
    current_predictions: Dict[str, float],
) -> List[PathologyDelta]:
    """Compute per-pathology probability deltas between two consecutive studies."""
    deltas: List[PathologyDelta] = []
    for label in PATHOLOGY_LABELS:
        prior_val = round(float(prior_predictions.get(label, 0.0)), 4)
        curr_val = round(float(current_predictions.get(label, 0.0)), 4)
        diff = round(curr_val - prior_val, 4)
        deltas.append(
            PathologyDelta(
                label=label,
                prior_probability=prior_val,
                current_probability=curr_val,
                delta=diff,
                trend=_classify_trend(label, diff),
            )
        )
    return deltas


def build_change_summary(
    deltas: List[PathologyDelta],
    prior_date: Optional[datetime],
    current_date: Optional[datetime],
) -> str:
    """Create a concise clinical narrative summarizing changes since the prior visit."""
    if not deltas or prior_date is None:
        return "Baseline chest radiograph; no prior study available for longitudinal comparison."

    worsened = [d for d in deltas if d.trend == "worsened" and d.label != "No Finding"]
    improved = [d for d in deltas if d.trend == "improved" and d.label != "No Finding"]

    prior_str = prior_date.strftime("%Y-%m-%d")
    curr_str = current_date.strftime("%Y-%m-%d") if current_date else "current visit"

    parts: List[str] = [f"Interval comparison ({prior_str} -> {curr_str}):"]
    if worsened:
        items = ", ".join(
            f"{d.label} ({d.prior_probability:.0%} -> {d.current_probability:.0%}, +{d.delta:.0%})"
            for d in sorted(worsened, key=lambda x: x.delta, reverse=True)
        )
        parts.append(f"Increased suspicion / progression in {items}.")
    if improved:
        items = ", ".join(
            f"{d.label} ({d.prior_probability:.0%} -> {d.current_probability:.0%}, {d.delta:.0%})"
            for d in sorted(improved, key=lambda x: x.delta)
        )
        parts.append(f"Interval improvement / reduced confidence in {items}.")
    if not worsened and not improved:
        parts.append("No significant interval radiographic change across tracked thoracic pathologies.")
    return " ".join(parts)


def get_patient_progression(
    db: Session,
    patient: Patient,
    up_to_study_id: Optional[int] = None,
) -> ProgressionResponse:
    """Build longitudinal timeline, deltas, and narrative summary for a patient."""
    rows: List[Tuple[Study, Visit]] = db.execute(
        select(Study, Visit)
        .join(Visit, Study.visit_id == Visit.id)
        .where(Study.patient_id == patient.id)
        .order_by(Visit.visit_date.asc(), Study.created_at.asc(), Study.id.asc())
    ).all()

    timeline: List[ProgressionPoint] = []
    for study, visit in rows:
        timeline.append(
            ProgressionPoint(
                study_id=study.id,
                visit_id=visit.id,
                date=visit.visit_date or study.created_at,
                primary_finding=study.primary_finding,
                primary_confidence=study.primary_confidence,
                predictions=study.predictions_json,
            )
        )
        if up_to_study_id is not None and study.id == up_to_study_id:
            break

    if len(timeline) >= 2:
        prior = timeline[-2]
        current = timeline[-1]
        deltas = compute_study_deltas(prior.predictions, current.predictions)
        summary = build_change_summary(deltas, prior.date, current.date)
    elif len(timeline) == 1:
        current = timeline[0]
        deltas = compute_study_deltas({}, current.predictions)
        summary = build_change_summary([], None, current.date)
    else:
        deltas = []
        summary = "No imaging studies recorded for this patient yet."

    return ProgressionResponse(
        patient_id=patient.id,
        patient_code=patient.patient_code,
        timeline=timeline,
        deltas=deltas,
        summary=summary,
    )
