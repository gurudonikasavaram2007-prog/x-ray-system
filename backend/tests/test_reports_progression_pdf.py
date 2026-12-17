"""Unit tests for progression tracking, structured report workflow, RBAC approval, and PDF export."""

import io
from datetime import datetime, timedelta, timezone

import numpy as np
from fastapi.testclient import TestClient
from PIL import Image

from app.services.progression_service import build_change_summary, compute_study_deltas


def _make_synthetic_png_bytes(width: int = 224, height: int = 224) -> bytes:
    arr = np.full((height, width), 120, dtype=np.uint8)
    buf = io.BytesIO()
    Image.fromarray(arr, mode="L").save(buf, format="PNG")
    return buf.getvalue()


def _login(client: TestClient, email: str, password: str) -> str:
    return client.post(
        "/api/v1/auth/login", json={"email": email, "password": password}
    ).json()["access_token"]


def test_progression_delta_logic():
    prior = {"Pneumonia": 0.25, "Cardiomegaly": 0.40, "No Finding": 0.60}
    curr = {"Pneumonia": 0.72, "Cardiomegaly": 0.39, "No Finding": 0.28}
    deltas = compute_study_deltas(prior, curr)
    pneu = next(d for d in deltas if d.label == "Pneumonia")
    cardio = next(d for d in deltas if d.label == "Cardiomegaly")
    assert pneu.trend == "worsened"
    assert abs(pneu.delta - 0.47) < 1e-4
    assert cardio.trend == "stable"

    summary = build_change_summary(
        deltas,
        datetime(2026, 1, 1, tzinfo=timezone.utc),
        datetime(2026, 1, 15, tzinfo=timezone.utc),
    )
    assert "Pneumonia" in summary
    assert "2026-01-01 -> 2026-01-15" in summary


def test_report_generation_edit_approve_and_pdf(client: TestClient):
    rad_token = _login(client, "radiologist@medvision.ai", "RadioPass123!")
    phys_token = _login(client, "physician@medvision.ai", "PhysicianPass123!")
    rad_headers = {"Authorization": f"Bearer {rad_token}"}
    phys_headers = {"Authorization": f"Bearer {phys_token}"}

    patient = client.post(
        "/api/v1/patients",
        headers=rad_headers,
        json={
            "mrn": "MRN-RPT-100",
            "full_name": "Clara Clinical",
            "date_of_birth": "1959-11-20",
            "sex": "F",
            "clinical_notes": "COPD history",
        },
    ).json()

    # Visit 1 + Study 1
    v1 = client.post(
        f"/api/v1/patients/{patient['id']}/visits",
        headers=rad_headers,
        json={
            "visit_date": (datetime.now(timezone.utc) - timedelta(days=14)).isoformat(),
            "reason_for_visit": "Baseline dyspnea evaluation",
        },
    ).json()
    s1 = client.post(
        "/api/v1/studies/upload",
        headers=rad_headers,
        data={"patient_id": str(patient["id"]), "visit_id": str(v1["id"]), "view_position": "PA"},
        files={"file": ("visit1.png", _make_synthetic_png_bytes(), "image/png")},
    ).json()

    # Visit 2 + Study 2
    v2 = client.post(
        f"/api/v1/patients/{patient['id']}/visits",
        headers=rad_headers,
        json={
            "visit_date": datetime.now(timezone.utc).isoformat(),
            "reason_for_visit": "Follow-up chest radiograph",
        },
    ).json()
    s2 = client.post(
        "/api/v1/studies/upload",
        headers=rad_headers,
        data={"patient_id": str(patient["id"]), "visit_id": str(v2["id"]), "view_position": "PA"},
        files={"file": ("visit2.png", _make_synthetic_png_bytes(), "image/png")},
    ).json()

    prog = client.get(f"/api/v1/patients/{patient['id']}/progression", headers=phys_headers)
    assert prog.status_code == 200
    assert len(prog.json()["timeline"]) == 2
    assert "Interval comparison" in prog.json()["summary"]

    # Generate report
    gen = client.post(
        "/api/v1/reports/generate",
        headers=rad_headers,
        json={"study_id": s2["id"], "additional_context": "SpO2 94% on room air"},
    )
    assert gen.status_code == 201, gen.text
    report = gen.json()
    assert report["status"] == "draft"
    assert report["generation_mode"] == "template"

    # Physician cannot edit or approve
    assert (
        client.post(f"/api/v1/reports/{report['id']}/approve", headers=phys_headers).status_code
        == 403
    )

    # Radiologist edits & approves
    edited = client.patch(
        f"/api/v1/reports/{report['id']}",
        headers=rad_headers,
        json={"impression": "Revised radiologist impression: correlate clinically."},
    )
    assert edited.status_code == 200
    assert edited.json()["version"] == 2

    approved = client.post(f"/api/v1/reports/{report['id']}/approve", headers=rad_headers)
    assert approved.status_code == 200
    assert approved.json()["status"] == "approved"
    assert approved.json()["approved_at"] is not None

    # PDF export
    pdf_resp = client.get(f"/api/v1/reports/{report['id']}/pdf", headers=phys_headers)
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers["content-type"] == "application/pdf"
    assert pdf_resp.content.startswith(b"%PDF-")
