"""Unit tests for authentication, RBAC, patient/visit management, and PHI-safe audit logs."""

from fastapi.testclient import TestClient


def _login(client: TestClient, email: str, password: str) -> str:
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


def test_health_endpoint(client: TestClient):
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert "not a substitute for professional medical judgment" in body["disclaimer"].lower()


def test_rbac_user_management(client: TestClient):
    physician_token = _login(client, "physician@medvision.ai", "PhysicianPass123!")
    resp = client.get(
        "/api/v1/auth/users",
        headers={"Authorization": f"Bearer {physician_token}"},
    )
    assert resp.status_code == 403

    admin_token = _login(client, "admin@medvision.ai", "AdminPass123!")
    list_resp = client.get(
        "/api/v1/auth/users",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert list_resp.status_code == 200
    assert len(list_resp.json()) >= 3

    create_resp = client.post(
        "/api/v1/auth/users",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "email": "new.rad@medvision.ai",
            "full_name": "Dr. New Radiologist",
            "password": "StrongPassword123!",
            "role": "radiologist",
        },
    )
    assert create_resp.status_code == 201
    assert create_resp.json()["role"] == "radiologist"


def test_patient_visit_and_anonymized_audit(client: TestClient):
    rad_token = _login(client, "radiologist@medvision.ai", "RadioPass123!")
    headers = {"Authorization": f"Bearer {rad_token}"}

    patient_resp = client.post(
        "/api/v1/patients",
        headers=headers,
        json={
            "mrn": "MRN-998877",
            "full_name": "Alice Patient",
            "date_of_birth": "1972-04-12",
            "sex": "F",
            "clinical_notes": "Persistent cough x 2 weeks",
        },
    )
    assert patient_resp.status_code == 201
    patient = patient_resp.json()
    assert patient["patient_code"].startswith("PT-")
    assert patient["mrn_hash"].startswith("PT-REF-")

    visit_resp = client.post(
        f"/api/v1/patients/{patient['id']}/visits",
        headers=headers,
        json={
            "reason_for_visit": "Follow-up chest radiograph",
            "clinical_history": "Fever 38.4C, productive cough",
        },
    )
    assert visit_resp.status_code == 201
    assert visit_resp.json()["patient_id"] == patient["id"]

    audit_resp = client.get("/api/v1/audit", headers=headers)
    assert audit_resp.status_code == 200
    items = audit_resp.json()["items"]
    assert any(item["action"] == "PATIENT_REGISTERED" for item in items)
    # Ensure raw patient name and raw MRN do not leak into audit details
    serialized = str(items)
    assert "Alice Patient" not in serialized
    assert "MRN-998877" not in serialized
