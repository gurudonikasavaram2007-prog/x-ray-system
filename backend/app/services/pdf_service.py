"""Clinical PDF report exporter powered by ReportLab."""

import io
from pathlib import Path
from typing import List, Optional

from reportlab.lib import colors
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    Image as RLImage,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.core.config import CLINICAL_DISCLAIMER
from app.models.patient import Patient
from app.models.report import Report
from app.models.study import Study
from app.models.user import User
from app.services.storage import resolve_storage_path


def _draw_footer(canvas, doc) -> None:
    """Render mandatory clinical disclaimer and page number on every PDF page."""
    canvas.saveState()
    canvas.setFont("Helvetica-Bold", 8)
    canvas.setFillColor(colors.HexColor("#991B1B"))
    canvas.drawString(0.65 * inch, 0.45 * inch, CLINICAL_DISCLAIMER)
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(colors.HexColor("#475569"))
    canvas.drawRightString(LETTER[0] - 0.65 * inch, 0.45 * inch, f"Page {doc.page}")
    canvas.restoreState()


def _safe_image_flowable(rel_path: Optional[str], width: float = 2.6 * inch) -> Optional[RLImage]:
    if not rel_path:
        return None
    try:
        path: Path = resolve_storage_path(rel_path)
        return RLImage(str(path), width=width, height=width)
    except (FileNotFoundError, ValueError):
        return None


def build_report_pdf(
    *,
    report: Report,
    study: Study,
    patient: Patient,
    author: Optional[User] = None,
    approver: Optional[User] = None,
) -> bytes:
    """Render a clinical radiology report + CXR/Grad-CAM images + disclaimer into PDF bytes."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=LETTER,
        leftMargin=0.65 * inch,
        rightMargin=0.65 * inch,
        topMargin=0.65 * inch,
        bottomMargin=0.75 * inch,
        title=f"MedVision AI Report - {patient.patient_code} - Study {study.id}",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "MedTitle",
        parent=styles["Heading1"],
        fontSize=16,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=4,
    )
    subtitle_style = ParagraphStyle(
        "MedSub",
        parent=styles["Normal"],
        fontSize=9,
        textColor=colors.HexColor("#475569"),
        spaceAfter=10,
    )
    section_head = ParagraphStyle(
        "SectionHead",
        parent=styles["Heading3"],
        fontSize=10.5,
        textColor=colors.HexColor("#0F766E"),
        spaceBefore=8,
        spaceAfter=3,
    )
    body_style = ParagraphStyle(
        "BodyTextMed",
        parent=styles["Normal"],
        fontSize=9.5,
        leading=13.5,
        textColor=colors.HexColor("#1E293B"),
    )

    story: List = []

    status_badge = (
        "APPROVED / FINALIZED" if report.status == "approved" else "DRAFT (PENDING APPROVAL)"
    )
    story.append(Paragraph("MedVision AI — Structured Thoracic Radiology Report", title_style))
    story.append(
        Paragraph(
            f"Report #{report.id} (v{report.version}) | Status: <b>{status_badge}</b> | "
            f"Model: {study.model_version}",
            subtitle_style,
        )
    )

    # Patient & Study metadata table
    meta_rows = [
        ["Patient Name", patient.full_name, "Patient Code", patient.patient_code],
        ["MRN", patient.mrn, "DOB / Sex", f"{patient.date_of_birth} / {patient.sex}"],
        ["Study ID", str(study.id), "Modality / View", f"{study.modality} / {study.view_position}"],
        [
            "Primary AI Flag",
            f"{study.primary_finding} ({study.primary_confidence:.1%})",
            "Study Date",
            study.created_at.strftime("%Y-%m-%d %H:%M UTC"),
        ],
    ]
    meta_table = Table(meta_rows, colWidths=[1.15 * inch, 2.35 * inch, 1.15 * inch, 2.35 * inch])
    meta_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#F1F5F9")),
                ("BACKGROUND", (2, 0), (2, -1), colors.HexColor("#F1F5F9")),
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(meta_table)
    story.append(Spacer(1, 10))

    # Structured 5 sections + change since last visit
    sections = [
        ("TECHNIQUE", report.technique),
        ("CLINICAL HISTORY", report.clinical_history),
        ("FINDINGS", report.findings),
        ("IMPRESSION", report.impression),
        ("RECOMMENDATIONS", report.recommendations),
    ]
    if report.change_since_last_visit:
        sections.append(("CHANGE SINCE LAST VISIT", report.change_since_last_visit))

    for heading, text in sections:
        story.append(Paragraph(heading, section_head))
        story.append(Paragraph(text.replace("\n", "<br/>"), body_style))

    # AI Pathology Probabilities table
    story.append(Spacer(1, 10))
    story.append(Paragraph("AI CONFIDENCE SCORES", section_head))
    sorted_preds = sorted(
        (study.predictions_json or {}).items(),
        key=lambda item: item[1],
        reverse=True,
    )
    pred_rows = [["Pathology", "Confidence", "Pathology", "Confidence"]]
    for i in range(0, len(sorted_preds), 2):
        left = sorted_preds[i]
        right = sorted_preds[i + 1] if i + 1 < len(sorted_preds) else ("", None)
        pred_rows.append(
            [
                left[0],
                f"{left[1]:.1%}",
                right[0],
                f"{right[1]:.1%}" if right[1] is not None else "",
            ]
        )
    pred_table = Table(pred_rows, colWidths=[2.2 * inch, 1.3 * inch, 2.2 * inch, 1.3 * inch])
    pred_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F766E")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("PADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.append(pred_table)

    # Embedded CXR + Grad-CAM visual comparison
    clahe_img = _safe_image_flowable(study.processed_path)
    heatmap_rel = (study.heatmaps_json or {}).get(study.primary_finding)
    if not heatmap_rel and study.heatmaps_json:
        heatmap_rel = next(iter(study.heatmaps_json.values()))
    cam_img = _safe_image_flowable(heatmap_rel)

    if clahe_img and cam_img:
        story.append(Spacer(1, 10))
        story.append(Paragraph("RADIOGRAPH & GRAD-CAM EXPLAINABILITY", section_head))
        img_table = Table(
            [
                [clahe_img, cam_img],
                [
                    Paragraph("CLAHE-Enhanced Chest X-Ray", subtitle_style),
                    Paragraph(f"Grad-CAM Overlay ({study.primary_finding})", subtitle_style),
                ],
            ],
            colWidths=[3.5 * inch, 3.5 * inch],
        )
        img_table.setStyle(TableStyle([("ALIGN", (0, 0), (-1, -1), "CENTER")]))
        story.append(img_table)

    # Sign-off block
    story.append(Spacer(1, 10))
    author_name = author.full_name if author else f"User #{report.author_id}"
    approver_name = approver.full_name if approver else "Pending Radiologist Sign-Off"
    approved_str = (
        report.approved_at.strftime("%Y-%m-%d %H:%M UTC") if report.approved_at else "Not yet approved"
    )
    story.append(
        Paragraph(
            f"<b>Draft Author:</b> {author_name} &nbsp;&nbsp;|&nbsp;&nbsp; "
            f"<b>Approved By:</b> {approver_name} &nbsp;&nbsp;|&nbsp;&nbsp; "
            f"<b>Approved At:</b> {approved_str}",
            body_style,
        )
    )

    doc.build(story, onFirstPage=_draw_footer, onLaterPages=_draw_footer)
    return buf.getvalue()
