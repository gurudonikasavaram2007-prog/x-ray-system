# MedVision AI — REST API Reference (`/api/v1`)

All endpoints except `/health` and `/auth/login` require `Authorization: Bearer <jwt_token>`.

## Health
- `GET /api/v1/health` — Returns service health, environment, and mandatory disclaimer.

## Authentication & Users
- `POST /api/v1/auth/login` — Email/password login returning `{ access_token, token_type, user }`.
- `GET /api/v1/auth/me` — Current authenticated user profile.
- `GET /api/v1/auth/users` *(Admin)* — List all users.
- `POST /api/v1/auth/users` *(Admin)* — Create user (`admin`, `radiologist`, `physician`).
- `PATCH /api/v1/auth/users/{user_id}` *(Admin)* — Update user role or active status.

## Patients & Visits
- `GET /api/v1/patients?q=` — List/search patients.
- `POST /api/v1/patients` — Register patient (`mrn`, `full_name`, `date_of_birth`, `sex`, `clinical_notes`).
- `GET /api/v1/patients/{patient_id}` — Patient detail with visit list.
- `PATCH /api/v1/patients/{patient_id}` — Update demographics/clinical notes.
- `POST /api/v1/patients/{patient_id}/visits` — Record clinical visit.
- `GET /api/v1/patients/{patient_id}/visits` — List patient visits.
- `GET /api/v1/patients/{patient_id}/progression` — Longitudinal timeline, per-pathology deltas, and `"Change Since Last Visit"` summary.

## Studies, Inference & Grad-CAM
- `POST /api/v1/studies/upload` *(Admin, Radiologist)* — Multipart upload (`patient_id`, `visit_id`, `view_position`, `file`). Runs validation, CLAHE, DenseNet121 prediction, and Grad-CAM generation.
- `GET /api/v1/studies?patient_id=&visit_id=` — List analyzed studies.
- `GET /api/v1/studies/{study_id}` — Study metadata, 9-class probabilities, and heatmap index.
- `GET /api/v1/studies/{study_id}/image/{kind}?label=` — Authenticated PNG stream for `original`, `processed`, or `heatmap`.

## Clinical Reports & PDF
- `POST /api/v1/reports/generate` *(Admin, Radiologist)* — Generate structured 5-section draft report.
- `GET /api/v1/reports/study/{study_id}` — Retrieve report by study ID.
- `GET /api/v1/reports/{report_id}` — Retrieve report by ID.
- `PATCH /api/v1/reports/{report_id}` *(Admin, Radiologist)* — Edit draft sections (reverts approved report back to `draft` for re-approval).
- `POST /api/v1/reports/{report_id}/approve` *(Admin, Radiologist)* — Finalize & sign off report.
- `GET /api/v1/reports/{report_id}/pdf` — Download ReportLab PDF containing structured findings, images, and disclaimer.

## Audit Logs
- `GET /api/v1/audit?action=&resource_type=&patient_ref=` *(Admin, Radiologist)* — Paginated PHI-anonymized audit trail.
