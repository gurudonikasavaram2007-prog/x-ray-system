"""FastAPI application entrypoint for MedVision AI."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import CLINICAL_DISCLAIMER, get_settings
from app.core.database import SessionLocal, engine
from app.core.logging import logger
from app.core.seed import ensure_default_users, ensure_demo_clinical_data
from app.models import Base


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Initialize database schema and optional baseline users on startup."""
    settings = get_settings()
    if (
        settings.app_env.lower() == "production"
        and "dev-only-insecure" in settings.secret_key
    ):
        raise RuntimeError("SECRET_KEY must be replaced with a secure random value in production")
    settings.storage_path  # ensure storage directory exists
    Base.metadata.create_all(bind=engine)
    if settings.seed_demo_data:
        with SessionLocal() as db:
            ensure_default_users(db)
            if settings.app_env != "test":
                ensure_demo_clinical_data(db)
    logger.info("MedVision AI backend initialized (%s)", settings.app_env)
    yield


def create_app() -> FastAPI:
    """Construct and configure the FastAPI application."""
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description=f"Intelligent Chest X-Ray Analysis & Clinical Reporting System. {CLINICAL_DISCLAIMER}",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(api_router, prefix=settings.api_v1_prefix)
    return app


app = create_app()
