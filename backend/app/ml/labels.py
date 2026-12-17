"""Canonical pathology labels and mapping helpers for chest X-ray classification."""

from typing import Dict, List

from app.core.config import PATHOLOGY_LABELS

ABNORMALITY_LABELS: List[str] = [lbl for lbl in PATHOLOGY_LABELS if lbl != "No Finding"]

# Mapping from torchxrayvision `densenet121-res224-all` pathology names to canonical labels.
XRV_TO_CANONICAL: Dict[str, List[str]] = {
    "Pneumonia": ["Pneumonia"],
    "Cardiomegaly": ["Cardiomegaly"],
    "Pleural Effusion": ["Effusion"],
    "Atelectasis": ["Atelectasis"],
    "Edema": ["Edema"],
    "Consolidation": ["Consolidation"],
    "Pneumothorax": ["Pneumothorax"],
    "Nodule/Mass": ["Nodule", "Mass"],
}


def map_xrv_probabilities(raw_scores: Dict[str, float]) -> Dict[str, float]:
    """Map torchxrayvision pathology scores into the 9 canonical MedVision AI labels."""
    mapped: Dict[str, float] = {}
    for canonical, sources in XRV_TO_CANONICAL.items():
        vals = [float(raw_scores[s]) for s in sources if s in raw_scores]
        mapped[canonical] = round(max(vals) if vals else 0.0, 4)

    max_abnormality = max((mapped[lbl] for lbl in ABNORMALITY_LABELS), default=0.0)
    mapped["No Finding"] = round(max(0.0, min(1.0, 1.0 - max_abnormality)), 4)
    return mapped


def summarize_primary_finding(
    predictions: Dict[str, float],
    threshold: float = 0.50,
) -> tuple[str, float]:
    """Select the primary finding label and confidence score from 9-class predictions."""
    abnormal_sorted = sorted(
        ((lbl, float(predictions.get(lbl, 0.0))) for lbl in ABNORMALITY_LABELS),
        key=lambda item: item[1],
        reverse=True,
    )
    top_abn_label, top_abn_prob = abnormal_sorted[0]
    if top_abn_prob >= threshold:
        return top_abn_label, round(top_abn_prob, 4)
    no_finding_prob = float(predictions.get("No Finding", max(0.0, 1.0 - top_abn_prob)))
    return "No Finding", round(no_finding_prob, 4)
