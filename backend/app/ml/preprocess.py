"""Chest X-ray image validation, DICOM parsing (PHI-stripped), CLAHE enhancement, and tensor prep."""

import io
from dataclasses import dataclass
from typing import Any, Dict, Tuple

import cv2
import numpy as np
import pydicom
import torch
from PIL import Image, UnidentifiedImageError

IMAGE_SIZE = 224
ALLOWED_EXTENSIONS = {".dcm", ".dicom", ".png", ".jpg", ".jpeg"}

# Only technical, non-identifying DICOM tags are extracted.
SAFE_DICOM_TAGS = (
    "Modality",
    "ViewPosition",
    "BodyPartExamined",
    "PhotometricInterpretation",
    "Rows",
    "Columns",
    "StudyDescription",
)


@dataclass
class PreprocessedStudy:
    """Container holding validated raw preview, CLAHE-enhanced image, and metadata."""

    modality: str
    view_position: str
    original_png_bytes: bytes
    clahe_png_bytes: bytes
    clahe_gray_224: np.ndarray
    dicom_metadata: Dict[str, Any]


def _detect_modality(filename: str, raw_bytes: bytes) -> str:
    ext = ""
    if "." in filename:
        ext = "." + filename.rsplit(".", 1)[-1].lower()
    if ext and ext not in ALLOWED_EXTENSIONS:
        raise ValueError(f"Unsupported file extension '{ext}'. Allowed: DICOM, PNG, JPG.")

    is_dicom_magic = len(raw_bytes) > 132 and raw_bytes[128:132] == b"DICM"
    if ext in {".dcm", ".dicom"} or is_dicom_magic:
        return "DICOM"
    if raw_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return "PNG"
    if raw_bytes.startswith(b"\xff\xd8\xff"):
        return "JPG"
    if ext == ".png":
        return "PNG"
    if ext in {".jpg", ".jpeg"}:
        return "JPG"
    raise ValueError("Uploaded file is not a valid DICOM, PNG, or JPEG image.")


def _normalize_uint8(arr: np.ndarray) -> np.ndarray:
    arr = arr.astype(np.float32)
    min_val = float(np.min(arr))
    max_val = float(np.max(arr))
    if max_val - min_val < 1e-6:
        return np.zeros(arr.shape, dtype=np.uint8)
    scaled = (arr - min_val) / (max_val - min_val) * 255.0
    return np.clip(scaled, 0, 255).astype(np.uint8)


def _decode_dicom(raw_bytes: bytes) -> Tuple[np.ndarray, Dict[str, Any], str]:
    try:
        ds = pydicom.dcmread(io.BytesIO(raw_bytes), force=True)
        pixels = ds.pixel_array.astype(np.float32)
    except Exception as exc:
        raise ValueError(f"Failed to decode DICOM pixel data: {exc}") from exc

    slope = float(getattr(ds, "RescaleSlope", 1.0))
    intercept = float(getattr(ds, "RescaleIntercept", 0.0))
    pixels = pixels * slope + intercept

    if pixels.ndim == 3:
        pixels = pixels[..., 0]

    photometric = str(getattr(ds, "PhotometricInterpretation", "")).upper()
    norm = _normalize_uint8(pixels)
    if photometric == "MONOCHROME1":
        norm = 255 - norm

    metadata: Dict[str, Any] = {}
    for tag in SAFE_DICOM_TAGS:
        val = getattr(ds, tag, None)
        if val is not None:
            metadata[tag] = str(val)

    view_pos = str(getattr(ds, "ViewPosition", "PA") or "PA").strip()[:32]
    return norm, metadata, view_pos


def _decode_standard_image(raw_bytes: bytes) -> np.ndarray:
    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            gray = img.convert("L")
            return np.array(gray, dtype=np.uint8)
    except (UnidentifiedImageError, OSError) as exc:
        raise ValueError(f"Failed to decode image file: {exc}") from exc


def apply_clahe(gray_image: np.ndarray, clip_limit: float = 2.0) -> np.ndarray:
    """Apply Contrast Limited Adaptive Histogram Equalization to a grayscale chest X-ray."""
    clahe = cv2.createCLAHE(clipLimit=clip_limit, tileGridSize=(8, 8))
    return clahe.apply(gray_image)


def _encode_png(gray_or_rgb: np.ndarray) -> bytes:
    success, buf = cv2.imencode(".png", gray_or_rgb)
    if not success:
        raise RuntimeError("Failed to encode image to PNG")
    return buf.tobytes()


def preprocess_xray(
    raw_bytes: bytes,
    filename: str,
    default_view_position: str = "PA",
) -> PreprocessedStudy:
    """Validate, decode, CLAHE-enhance, and resize an uploaded chest X-ray."""
    if not raw_bytes:
        raise ValueError("Uploaded file is empty.")

    modality = _detect_modality(filename, raw_bytes)
    dicom_metadata: Dict[str, Any] = {}
    view_position = default_view_position

    if modality == "DICOM":
        gray_orig, dicom_metadata, parsed_view = _decode_dicom(raw_bytes)
        if parsed_view:
            view_position = parsed_view
    else:
        gray_orig = _decode_standard_image(raw_bytes)

    if gray_orig.shape[0] < 32 or gray_orig.shape[1] < 32:
        raise ValueError("Image resolution is too small (minimum 32x32 pixels).")

    resized_orig = cv2.resize(
        gray_orig, (IMAGE_SIZE, IMAGE_SIZE), interpolation=cv2.INTER_AREA
    )
    clahe_224 = apply_clahe(resized_orig)

    return PreprocessedStudy(
        modality=modality,
        view_position=view_position,
        original_png_bytes=_encode_png(gray_orig),
        clahe_png_bytes=_encode_png(clahe_224),
        clahe_gray_224=clahe_224,
        dicom_metadata=dicom_metadata,
    )


def to_torchvision_tensor(clahe_gray_224: np.ndarray) -> torch.Tensor:
    """Convert 224x224 uint8 grayscale array into ImageNet-normalized (1, 3, 224, 224) tensor."""
    img = clahe_gray_224.astype(np.float32) / 255.0
    rgb = np.stack([img, img, img], axis=0)
    mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)[:, None, None]
    std = np.array([0.229, 0.224, 0.225], dtype=np.float32)[:, None, None]
    normalized = (rgb - mean) / std
    return torch.from_numpy(normalized).unsqueeze(0)


def to_xrv_tensor(clahe_gray_224: np.ndarray) -> torch.Tensor:
    """Convert 224x224 uint8 grayscale array into torchxrayvision [-1024, 1024] (1, 1, 224, 224) tensor."""
    img = clahe_gray_224.astype(np.float32)
    scaled = (2.0 * (img / 255.0) - 1.0) * 1024.0
    return torch.from_numpy(scaled).unsqueeze(0).unsqueeze(0)
