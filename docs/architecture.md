# MedVision AI — System Architecture

> **Clinical Safety Disclaimer**: *AI-assisted decision support only. Not a substitute for professional medical judgment.*

## 1. High-Level Architecture

MedVision AI separates clinical presentation, API orchestration, ML inference/explainability, and persistent storage:

1. **Presentation Layer (`frontend/`)**:
   - React 18 + TypeScript + Tailwind CSS + Recharts.
   - Authenticated via JWT stored client-side; image previews & PDFs are fetched via authenticated blob requests so raw radiographs are never exposed publicly.
   - Interactive CXR Viewer supports zoom, drag-pan, windowing (brightness/contrast/invert), CLAHE vs. Original toggle, and per-pathology Grad-CAM overlay blending.
2. **API & Domain Layer (`backend/app/`)**:
   - FastAPI REST API (`/api/v1`) with strict RBAC (`admin`, `radiologist`, `physician`).
   - SQLAlchemy 2.0 ORM supporting SQLite locally and PostgreSQL in production via `DATABASE_URL`.
   - `audit_service` + `PHIScrubbingFilter` ensure all study analyses, report generations, edits, approvals, and PDF exports are logged using SHA-256 anonymized `patient_ref` values.
3. **ML & Explainability Engine (`backend/app/ml/` & `ml/`)**:
   - **Preprocessing**: Validates DICOM/PNG/JPG, strips identifying DICOM tags, handles `MONOCHROME1` photometric inversion, resizes to `224×224`, and applies CLAHE (`clipLimit=2.0`, `tileGridSize=(8,8)`).
   - **Backbone**: DenseNet121 multi-label classifier (`torchxrayvision` `densenet121-res224-all` or custom fine-tuned `torchvision` DenseNet121, plus an offline architectural fallback).
   - **Explainability**: Grad-CAM targeting `features.denseblock4` with inplace ReLU disabled to guarantee clean gradient backpropagation.
4. **Reporting & PDF Export**:
   - Longitudinal progression engine computes per-pathology confidence deltas (`improved`, `worsened`, `stable`) and generates a `"Change Since Last Visit"` narrative.
   - Structured 5-section report (`Technique`, `Clinical History`, `Findings`, `Impression`, `Recommendations`) via configurable OpenAI-compatible LLM API (anonymized context only) with deterministic Jinja2 fallback.
   - ReportLab renders multi-page PDFs embedding CLAHE + Grad-CAM images and the mandatory disclaimer footer on every page.
