"""Patient and Visit ORM models."""

from datetime import date, datetime
from typing import List, Optional

from sqlalchemy import Date, DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, utcnow


class Patient(Base, TimestampMixin):
    """Patient demographic record with anonymized MRN hash for logging."""

    __tablename__ = "patients"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    patient_code: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    mrn: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    mrn_hash: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    date_of_birth: Mapped[date] = mapped_column(Date, nullable=False)
    sex: Mapped[str] = mapped_column(String(16), nullable=False)
    clinical_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)

    visits: Mapped[List["Visit"]] = relationship(
        back_populates="patient",
        cascade="all, delete-orphan",
        order_by="Visit.visit_date.desc()",
    )
    studies: Mapped[List["Study"]] = relationship(
        back_populates="patient",
        cascade="all, delete-orphan",
        order_by="Study.created_at.desc()",
    )


class Visit(Base, TimestampMixin):
    """Clinical encounter associated with a patient."""

    __tablename__ = "visits"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    patient_id: Mapped[int] = mapped_column(
        ForeignKey("patients.id", ondelete="CASCADE"), index=True, nullable=False
    )
    visit_date: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False, index=True
    )
    reason_for_visit: Mapped[str] = mapped_column(String(255), nullable=False)
    clinical_history: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    attending_physician_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id"), nullable=True
    )

    patient: Mapped["Patient"] = relationship(back_populates="visits")
    studies: Mapped[List["Study"]] = relationship(back_populates="visit")
