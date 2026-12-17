# MedVision AI — Intelligent Chest X-Ray Analysis & Clinical Reporting System

> **Research & Clinical Safety Disclaimer**: *This software is a research and demonstration tool only — it is **not** a certified medical device (FDA/CE/MDR) and is **AI-assisted decision support only; not a substitute for professional medical judgment**.*

MedVision AI is an end-to-end radiology intelligence platform designed to assist radiologists and clinicians with automated chest radiograph preprocessing and multi-label screening, Grad-CAM spatial explainability, structured clinical report drafting with radiologist sign-off, longitudinal disease progression tracking, and PDF export.

---

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS (Light/Dark mode), Recharts, Lucide Icons, Axios
- **Backend**: FastAPI, SQLAlchemy 2.0, SQLite (PostgreSQL-ready via `DATABASE_URL`), PyJWT, bcrypt, Pydantic v2
- **ML & Explainability**: PyTorch, `torchvision` (DenseNet121), `torchxrayvision` (`densenet121-res224-all`), OpenCV (CLAHE), `pydicom`, Grad-CAM
- **Reporting & PDF**: Configurable OpenAI-compatible LLM API + Jinja2 template fallback, ReportLab PDF export
- **Packaging**: Docker & Docker Compose (`backend` + `frontend` Nginx reverse proxy)

---

## System Architecture

```mermaid
flowchart LR
    UI["React + Vite + Tailwind + Recharts\n(CXR Viewer, Grad-CAM, Report Editor, Progression)"]
    API["FastAPI REST API (/api/v1)\nJWT Auth + RBAC (Admin, Radiologist, Physician)"]
    ML["ML Pipeline\nDICOM/PNG -> CLAHE -> DenseNet121 (9 classes) -> Grad-CAM"]
    RPT["Reporting & PDF\nLLM API / Jinja2 Fallback -> Approval Gate -> ReportLab PDF"]
    DB[("SQLite / PostgreSQL\n+ PHI-Masked AuditLog")]
    FS["Local Storage Volume\n(CXR, CLAHE, Heatmaps)"]

    UI <-->|HTTPS / JSON + JWT| API
    API --> ML
    API --> RPT
    API --> DB
    ML --> FS
```

---

## Core Capabilities

1. **Patient & Visit Management**: Register patients (`PT-1001`, MRN, DOB, sex, clinical notes), track chronological encounters, and hash MRNs (`PT-REF-*`) in logs.
2. **DICOM / PNG / JPG Ingestion & Preprocessing**: Validates uploads, strips identifying DICOM PHI tags before logging, handles `MONOCHROME1` inversion, applies **CLAHE** contrast enhancement, and resizes to `224×224`.
3. **Multi-Label Abnormality Detection (DenseNet121)**: Evaluates 9 thoracic classes — `Pneumonia`, `Cardiomegaly`, `Pleural Effusion`, `Atelectasis`, `Edema`, `Consolidation`, `Pneumothorax`, `Nodule/Mass`, and `No Finding` — using pretrained `torchxrayvision` (`densenet121-res224-all`), custom fine-tuned `torchvision` DenseNet121 checkpoints, or an offline architectural fallback.
4. **Grad-CAM Explainability**: Computes spatial attention overlays on DenseNet121's `features.denseblock4` for top findings and any selected pathology on demand.
5. **Structured Clinical Reporting + Approval Workflow**: Drafts `Technique`, `Clinical History`, `Findings`, `Impression`, and `Recommendations` via a configurable OpenAI-compatible LLM API (sending anonymized clinical context only) with an automatic deterministic **Jinja2** fallback. Radiologists can edit drafts and must explicitly approve before finalization.
6. **Disease Progression Tracking**: Compares prior vs. current visits for a patient, plots multi-visit confidence trends (Recharts), and generates an interval `"Change Since Last Visit"` delta summary.
7. **PDF Export (ReportLab)**: Generates clinical PDFs containing structured findings, AI confidence table, side-by-side CLAHE radiograph + Grad-CAM overlay, sign-off block, and the mandatory disclaimer on every page.
8. **Role-Based Auth (JWT) & Immutable Audit Log**: Supports `admin`, `radiologist`, and `physician` roles and logs every login, study analysis, Grad-CAM generation, report edit, approval, and PDF export with anonymized `patient_ref`.

---

## Screenshots

### Radiology Command Center (Dark PACS Workstation)
![Dashboard](docs/screenshots/dashboard.png)

### Guided Chest X-Ray Upload & AI Analysis (`/upload`)
![Guided Upload](docs/screenshots/upload_page.png)

### Study Workspace — Side-by-Side CXR Viewer, Grad-CAM & Structured Report Editor
![Study Workspace](docs/screenshots/study_workspace.png)

### Longitudinal Disease Progression Timeline & Interval Deltas
![Disease Progression](docs/screenshots/progression_timeline.png)

### PHI-Anonymized Audit Trail (Light Mode)
![Audit Log](docs/screenshots/audit_log_light.png)

---

## Project Structure

```text
medvision-ai/
├── backend/
│   ├── app/
│   │   ├── api/          # FastAPI deps, router, and REST v1 routes
│   │   ├── core/         # Config (.env), PHI-scrubbing logger, JWT/bcrypt, DB, demo seeder
│   │   ├── ml/           # Preprocessing (DICOM/CLAHE), DenseNet121, Grad-CAM
│   │   ├── models/       # SQLAlchemy 2.0 ORM models (User, Patient, Visit, Study, Report, AuditLog)
│   │   ├── schemas/      # Pydantic v2 request/response contracts
│   │   ├── services/     # Inference, progression, LLM/Jinja2 reporting, ReportLab PDF, audit
│   │   └── templates/    # clinical_report.j2
│   ├── tests/            # Pytest suite (auth/RBAC, ML/DICOM/Grad-CAM, reports/progression/PDF)
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── api/          # Axios client + authenticated image/PDF blob helpers
│   │   ├── components/   # Layout, XrayViewer, FindingsPanel, ProgressionCharts, ReportEditor
│   │   ├── hooks/        # AuthContext & Light/Dark ThemeContext
│   │   └── pages/        # Login, Dashboard, Patients, PatientDetail, StudyWorkspace, AuditLog
│   ├── package.json
│   └── Dockerfile
├── ml/
│   ├── train.py          # DenseNet121 multi-label training on NIH/CheXpert/MIMIC-style CSV
│   ├── evaluate.py       # Per-class AUROC & F1 evaluation script
│   ├── gradcam.py        # Standalone Grad-CAM CLI tool
│   └── notebooks/        # exploration_and_eval.ipynb
├── docs/
│   ├── architecture.md
│   ├── api.md
│   ├── model_card.md
│   └── screenshots/
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## Quick Start

### Option 1: One-Command Run with Docker Compose

```bash
cd medvision-ai
cp .env.example .env
docker compose up --build
```

- **Frontend**: http://localhost:3000
- **Backend API & Swagger Docs**: http://localhost:8000/docs

### Option 2: Manual Local Run

#### 1. Backend (FastAPI + SQLite)
```bash
cd medvision-ai/backend
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# macOS/Linux:        source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
On first startup (with `SEED_DEMO_DATA=true`), the backend creates the SQLite schema and seeds 3 demo RBAC accounts, 2 patients (`PT-1001`, `PT-1002`), 4 longitudinal studies, Grad-CAM overlays, and sample reports.

#### 2. Frontend (React + Vite + Tailwind)
```bash
cd medvision-ai/frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```
Open http://127.0.0.1:5173 in your browser.

### Demo Credentials

| Role | Email | Password | Capabilities |
| :--- | :--- | :--- | :--- |
| **Radiologist** | `radiologist@medvision.ai` | `RadioPass123!` | Patients, X-ray upload/inference, Grad-CAM, edit & approve reports, PDF export, audit log |
| **Physician** | `physician@medvision.ai` | `PhysicianPass123!` | View patients, visits, X-rays, progression timelines, finalized reports & PDFs |
| **Admin** | `admin@medvision.ai` | `AdminPass123!` | Full clinical access + user management & audit logs |

### Environment Variables (`.env.example`)

Copy [`.env.example`](.env.example) to `.env` before running in production and replace `SECRET_KEY`:

| Variable | Default (`.env.example`) | Description |
| :--- | :--- | :--- |
| `APP_ENV` | `development` | Environment mode (`development`, `production`, `test`) |
| `SECRET_KEY` | `change-this-...` | HS256 JWT & MRN-hash signing secret (required in production) |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `480` | JWT expiration duration in minutes |
| `DATABASE_URL` | `sqlite:///./data/medvision.db` | SQLAlchemy URI (SQLite or PostgreSQL `postgresql+psycopg://...`) |
| `STORAGE_DIR` | `./data/storage` | Local directory for uploaded radiographs & Grad-CAM PNGs |
| `MODEL_BACKEND` | `auto` | `auto`, `torchxrayvision`, `torchvision`, or `fallback` |
| `MODEL_WEIGHTS_PATH` | *(empty)* | Optional path to fine-tuned 9-class DenseNet121 `.pt` weights |
| `PREDICTION_THRESHOLD` | `0.50` | Confidence threshold for flagging abnormalities |
| `LLM_API_KEY` | *(empty)* | OpenAI-compatible API key (empty uses Jinja2 template fallback) |
| `LLM_BASE_URL` | `https://api.openai.com/v1` | Base URL for OpenAI-compatible chat completions |
| `LLM_MODEL` | `gpt-4o-mini` | Model identifier used when `LLM_API_KEY` is configured |
| `CORS_ORIGINS` | `http://localhost:5173,http://localhost:3000` | Comma-separated allowed browser origins |
| `SEED_DEMO_DATA` | `true` | Seeds demo RBAC users, patients, and sample studies on empty DB |

---

## ML Pipeline: Training, Evaluation & Grad-CAM

### Train / Fine-Tune DenseNet121
Provide train and validation CSV manifests containing `image_path` plus the 9 binary label columns (`Pneumonia`, `Cardiomegaly`, `Pleural Effusion`, `Atelectasis`, `Edema`, `Consolidation`, `Pneumothorax`, `Nodule/Mass`, `No Finding`):

```bash
cd medvision-ai/ml
python train.py \
  --train-csv /path/to/train.csv \
  --val-csv /path/to/val.csv \
  --image-root /path/to/images \
  --output-dir ./checkpoints \
  --epochs 10 --batch-size 16
```
To serve your trained checkpoint in the backend, set `MODEL_WEIGHTS_PATH=/path/to/checkpoints/densenet121_medvision.pt` in `.env`. Without `MODEL_WEIGHTS_PATH`, the backend runs inference-only using `torchxrayvision` (`densenet121-res224-all`) when available (`MODEL_BACKEND=auto`) or the offline DenseNet121 fallback (`MODEL_BACKEND=fallback`).

### Evaluate Per-Class AUROC & F1
```bash
cd medvision-ai/ml
python evaluate.py \
  --test-csv /path/to/test.csv \
  --image-root /path/to/images \
  --weights ./checkpoints/densenet121_medvision.pt \
  --output-json eval_metrics.json
```

#### Verified Evaluation Output (2-Epoch Synthetic Smoke Run — 18 Test Studies)
*Note: The table below reports directly observed output from running `ml/train.py` (2 epochs, `--no-pretrained`) and `ml/evaluate.py` on an 18-study synthetic thoracic phantom manifest to verify the training and evaluation pipeline end-to-end. For clinical deployment, fine-tune on NIH ChestX-ray14 / CheXpert / MIMIC-CXR or run `MODEL_BACKEND=torchxrayvision` pretrained weights.*

| Pathology Class | AUROC | F1 Score |
| :--- | :---: | :---: |
| Pneumonia | 1.0000 | 0.0000 |
| Cardiomegaly | 0.0000 | 0.0000 |
| Pleural Effusion | 0.6385 | 0.4348 |
| Atelectasis | 0.6071 | 0.3636 |
| Edema | 0.7500 | 0.0000 |
| Consolidation | 1.0000 | 0.6667 |
| Pneumothorax | 0.0000 | 0.2857 |
| Nodule/Mass | 0.4196 | 0.3636 |
| No Finding | 0.8824 | 0.0000 |
| **Macro Average** | **0.5886** | **0.2349** |

### Standalone Grad-CAM CLI
```bash
cd medvision-ai/ml
python gradcam.py --image /path/to/chest_xray.png --label Pneumonia --output overlay.png
```

---

## Testing

```bash
# Backend + ML + Report + PDF unit/integration tests (9 tests)
cd medvision-ai/backend
pytest -v

# Frontend TypeScript check & production build
cd medvision-ai/frontend
npm run build
```

---

## Further Documentation
- [System Architecture](docs/architecture.md)
- [REST API Reference](docs/api.md)
- [Model Card & Clinical Limitations](docs/model_card.md)
