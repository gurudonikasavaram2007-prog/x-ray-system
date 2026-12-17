"""Main API v1 router aggregating domain endpoints."""

from fastapi import APIRouter

from app.api.routes import audit, auth, health, patients, progression, reports, studies

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(patients.router)
api_router.include_router(studies.router)
api_router.include_router(progression.router)
api_router.include_router(reports.router)
api_router.include_router(audit.router)
