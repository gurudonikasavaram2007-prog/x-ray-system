"""Chest X-ray Study ORM model storing image references, predictions, and Grad-CAM heatmaps."""

from typing import Any, Dict, Optional

from sqlalchemy import Float, ForeignKey, JSON, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin


class Study(Base, TimestampMixin):
    """Uploaded chest X-ray study and AI inference outputs."""

    __tablename__ = "studies"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    patient_id: Mapped[int] = mapped_column(
        ForeignKey("patients.id", ondelete="CASCADE"), index=True, nullable=False
    )
    visit_id: Mapped[int] = mapped_column(
        ForeignKey("visits.id", ondelete="CASCADE"), index=True, nullable=False
    )
    uploaded_by_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)

    modality: Mapped[str] = mapped_column(String(16), nullable=False)
    view_position: Mapped[str] = mapped_column(String(32), default="PA", nullable=False)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    original_path: Mapped[str] = mapped_column(String(512), nullable=False)
    processed_path: Mapped[str] = mapped_column(String(512), nullable=False)

    predictions_json: Mapped[Dict[str, float]] = mapped_column(JSON, default=dict, nullable=False)
    heatmaps_json: Mapped[Dict[str, str]] = mapped_column(JSON, default=dict, nullable=False)
    dicom_metadata_json: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)

    primary_finding: Mapped[str] = mapped_column(String(64), default="No Finding", nullable=False)
    primary_confidence: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    model_version: Mapped[str] = mapped_column(String(128), default="densenet121", nullable=False)

    patient = relationship("Patient", back_populates="studies")
    visit = relationship("Visit", back_populates="studies")
    report: Mapped[Optional["Report"]] = relationship(
        "Report", back_populates="study", uselist=False, cascade="all, delete-orphan"
    )
