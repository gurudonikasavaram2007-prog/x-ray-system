"""Study and prediction schemas."""

from datetime import datetime
from typing import Any, Dict, List

from pydantic import BaseModel, ConfigDict


class PredictionScore(BaseModel):
    """Single pathology confidence prediction."""

    label: str
    probability: float
    positive: bool


class StudyOut(BaseModel):
    """Chest X-ray study output with AI probabilities and heatmap keys."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    visit_id: int
    uploaded_by_id: int
    modality: str
    view_position: str
    original_filename: str
    predictions_json: Dict[str, float]
    heatmaps_json: Dict[str, str]
    dicom_metadata_json: Dict[str, Any]
    primary_finding: str
    primary_confidence: float
    model_version: str
    created_at: datetime


class StudyListOut(BaseModel):
    """Paginated study list."""

    items: List[StudyOut]
    total: int
