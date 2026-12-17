"""Unit tests for chest X-ray preprocessing, DenseNet121 inference, Grad-CAM, and study upload API."""

import io

import numpy as np
from fastapi.testclient import TestClient
from PIL import Image
from pydicom.dataset import Dataset, FileDataset
from pydicom.uid import ExplicitVRLittleEndian, SecondaryCaptureImageStorage

from app.core.config import PATHOLOGY_LABELS
from app.ml.gradcam import GradCAMGenerator
from app.ml.model import ChestXRayClassifier
from app.ml.preprocess import preprocess_xray


def _make_synthetic_png_bytes(width: int = 256, height: int = 256) -> bytes:
    yy, xx = np.mgrid[0:height, 0:width]
    # Synthetic thoracic silhouette (brighter spine/mediastinum, darker lung fields)
    img = np.full((height, width), 45, dtype=np.uint8)
    left_lung = ((xx - width * 0.32) / (width * 0.16)) ** 2 + ((yy - height * 0.48) / (height * 0.28)) ** 2 <= 1.0
    right_lung = ((xx - width * 0.68) / (width * 0.16)) ** 2 + ((yy - height * 0.48) / (height * 0.28)) ** 2 <= 1.0
    img[left_lung | right_lung] = 150
    img[:, int(width * 0.44):int(width * 0.56)] = 210

    buf = io.BytesIO()
    Image.fromarray(img, mode="L").save(buf, format="PNG")
    return buf.getvalue()


def _make_synthetic_dicom_bytes() -> bytes:
    file_meta = Dataset()
    file_meta.MediaStorageSOPClassUID = SecondaryCaptureImageStorage
    file_meta.MediaStorageSOPInstanceUID = "1.2.826.0.1.3680043.8.498.1"
    file_meta.TransferSyntaxUID = ExplicitVRLittleEndian

    ds = FileDataset("test.dcm", {}, file_meta=file_meta, preamble=b"\0" * 128)
    ds.PatientName = "PHI^SHOULD_NOT_BE_LOGGED"
    ds.PatientID = "SECRET-MRN-123"
    ds.Modality = "CR"
    ds.ViewPosition = "PA"
    ds.PhotometricInterpretation = "MONOCHROME2"
    ds.SamplesPerPixel = 1
    ds.Rows = 128
    ds.Columns = 128
    ds.BitsAllocated = 8
    ds.BitsStored = 8
    ds.HighBit = 7
    ds.PixelRepresentation = 0
    arr = np.linspace(20, 220, 128 * 128, dtype=np.uint8).reshape(128, 128)
    ds.PixelData = arr.tobytes()

    buf = io.BytesIO()
    ds.save_as(buf, write_like_original=False)
    return buf.getvalue()


def test_preprocess_png_and_clahe():
    raw = _make_synthetic_png_bytes()
    pre = preprocess_xray(raw, filename="cxr_sample.png")
    assert pre.modality == "PNG"
    assert pre.clahe_gray_224.shape == (224, 224)
    assert pre.clahe_gray_224.dtype == np.uint8
    assert len(pre.clahe_png_bytes) > 100


def test_preprocess_dicom_strips_phi():
    raw = _make_synthetic_dicom_bytes()
    pre = preprocess_xray(raw, filename="chest.dcm")
    assert pre.modality == "DICOM"
    assert pre.view_position == "PA"
    assert "PatientName" not in pre.dicom_metadata
    assert "PatientID" not in pre.dicom_metadata
    assert "PHI^SHOULD_NOT_BE_LOGGED" not in str(pre.dicom_metadata)
    assert pre.dicom_metadata.get("Modality") == "CR"


def test_classifier_and_gradcam_overlay():
    raw = _make_synthetic_png_bytes()
    pre = preprocess_xray(raw, filename="cxr.png")
    clf = ChestXRayClassifier(backend="fallback")
    preds = clf.predict(pre.clahe_gray_224)
    assert set(preds.keys()) == set(PATHOLOGY_LABELS)
    for score in preds.values():
        assert 0.0 <= score <= 1.0

    cam = GradCAMGenerator(clf)
    heatmap = cam.generate_heatmap_array(pre.clahe_gray_224, "Pneumonia")
    assert heatmap.shape == (224, 224)
    assert 0.0 <= float(heatmap.min()) <= float(heatmap.max()) <= 1.0

    overlay_png = cam.render_overlay_png(pre.clahe_gray_224, "Pneumonia")
    assert overlay_png.startswith(b"\x89PNG")


def test_study_upload_inference_and_image_routes(client: TestClient):
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "radiologist@medvision.ai", "password": "RadioPass123!"},
    )
    token = login_resp.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    patient = client.post(
        "/api/v1/patients",
        headers=headers,
        json={
            "mrn": "MRN-ML-001",
            "full_name": "John Doe",
            "date_of_birth": "1968-09-03",
            "sex": "M",
        },
    ).json()
    visit = client.post(
        f"/api/v1/patients/{patient['id']}/visits",
        headers=headers,
        json={"reason_for_visit": "Chest X-ray screening"},
    ).json()

    png_bytes = _make_synthetic_png_bytes()
    upload_resp = client.post(
        "/api/v1/studies/upload",
        headers=headers,
        data={"patient_id": str(patient["id"]), "visit_id": str(visit["id"]), "view_position": "PA"},
        files={"file": ("patient_cxr.png", png_bytes, "image/png")},
    )
    assert upload_resp.status_code == 201, upload_resp.text
    study = upload_resp.json()
    assert len(study["predictions_json"]) == 9
    assert len(study["heatmaps_json"]) >= 3

    for kind in ("original", "processed", "heatmap"):
        img_resp = client.get(
            f"/api/v1/studies/{study['id']}/image/{kind}",
            headers=headers,
            params={"label": "Cardiomegaly"} if kind == "heatmap" else None,
        )
        assert img_resp.status_code == 200
        assert img_resp.content.startswith(b"\x89PNG")
