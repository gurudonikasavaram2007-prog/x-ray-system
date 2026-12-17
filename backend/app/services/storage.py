"""Safe local storage service for chest X-ray images, heatmaps, and generated artifacts."""

import re
from pathlib import Path

from app.core.config import get_settings

_SAFE_SEGMENT_RE = re.compile(r"[^A-Za-z0-9._-]+")


def sanitize_filename(name: str) -> str:
    """Strip unsafe path characters from a filename."""
    cleaned = _SAFE_SEGMENT_RE.sub("_", Path(name).name).strip("._")
    return cleaned or "study.bin"


def save_study_bytes(study_dir_key: str, filename: str, data: bytes) -> str:
    """Save binary bytes inside the configured storage root and return a relative POSIX path."""
    root = get_settings().storage_path
    rel_dir = Path("studies") / sanitize_filename(study_dir_key)
    target_dir = (root / rel_dir).resolve()
    if root not in target_dir.parents and target_dir != root:
        raise ValueError("Invalid storage directory path")
    target_dir.mkdir(parents=True, exist_ok=True)

    safe_name = sanitize_filename(filename)
    target_file = (target_dir / safe_name).resolve()
    target_file.write_bytes(data)
    return (rel_dir / safe_name).as_posix()


def resolve_storage_path(relative_path: str) -> Path:
    """Safely resolve a relative storage path inside `settings.storage_path`."""
    root = get_settings().storage_path
    candidate = (root / relative_path).resolve()
    if root not in candidate.parents:
        raise ValueError("Attempted path traversal outside storage directory")
    if not candidate.is_file():
        raise FileNotFoundError(f"Stored artifact not found: {relative_path}")
    return candidate
