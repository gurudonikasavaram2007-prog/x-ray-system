"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

CLINICAL_DISCLAIMER = (
    "AI-assisted decision support only. Not a substitute for professional medical judgment."
)

PATHOLOGY_LABELS: List[str] = [
    "Pneumonia",
    "Cardiomegaly",
    "Pleural Effusion",
    "Atelectasis",
    "Edema",
    "Consolidation",
    "Pneumothorax",
    "Nodule/Mass",
    "No Finding",
]


class Settings(BaseSettings):
    """Typed application settings backed by `.env` and process environment."""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "MedVision AI"
    app_env: str = "development"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"

    secret_key: str = Field(
        default="dev-only-insecure-secret-key-replace-in-production",
        min_length=16,
    )
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 480

    database_url: str = "sqlite:///./data/medvision.db"
    storage_dir: str = "./data/storage"

    model_backend: str = "auto"
    model_weights_path: str = ""
    prediction_threshold: float = 0.50

    llm_api_key: str = ""
    llm_base_url: str = "https://api.openai.com/v1"
    llm_model: str = "gpt-4o-mini"
    llm_timeout_seconds: float = 20.0

    cors_origins: str = "http://localhost:5173,http://localhost:3000"
    seed_demo_data: bool = True

    @property
    def cors_origin_list(self) -> List[str]:
        """Parse comma-separated CORS origins into a clean list."""
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def storage_path(self) -> Path:
        """Resolve and ensure the root file storage directory exists."""
        path = Path(self.storage_dir).resolve()
        path.mkdir(parents=True, exist_ok=True)
        return path


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
