export type UserRole = "admin" | "radiologist" | "physician";

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface Patient {
  id: number;
  patient_code: string;
  mrn: string;
  mrn_hash: string;
  full_name: string;
  date_of_birth: string;
  sex: "M" | "F" | "O";
  clinical_notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Visit {
  id: number;
  patient_id: number;
  visit_date: string;
  reason_for_visit: string;
  clinical_history?: string | null;
  attending_physician_id?: number | null;
  created_at: string;
}

export interface PatientDetail extends Patient {
  visits: Visit[];
}

export interface Study {
  id: number;
  patient_id: number;
  visit_id: number;
  uploaded_by_id: number;
  modality: string;
  view_position: string;
  original_filename: string;
  predictions_json: Record<string, number>;
  heatmaps_json: Record<string, string>;
  dicom_metadata_json: Record<string, unknown>;
  primary_finding: string;
  primary_confidence: number;
  model_version: string;
  created_at: string;
}

export interface Report {
  id: number;
  study_id: number;
  author_id: number;
  approved_by_id?: number | null;
  status: "draft" | "approved";
  technique: string;
  clinical_history: string;
  findings: string;
  impression: string;
  recommendations: string;
  change_since_last_visit?: string | null;
  generation_mode: "llm" | "template";
  version: number;
  approved_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PathologyDelta {
  label: string;
  prior_probability: number;
  current_probability: number;
  delta: number;
  trend: "improved" | "worsened" | "stable";
}

export interface ProgressionPoint {
  study_id: number;
  visit_id: number;
  date: string;
  primary_finding: string;
  primary_confidence: number;
  predictions: Record<string, number>;
}

export interface ProgressionResponse {
  patient_id: number;
  patient_code: string;
  timeline: ProgressionPoint[];
  deltas: PathologyDelta[];
  summary: string;
}

export interface AuditLog {
  id: number;
  actor_id?: number | null;
  actor_role: string;
  action: string;
  resource_type: string;
  resource_id: string;
  patient_ref?: string | null;
  details_json: Record<string, unknown>;
  created_at: string;
}

export interface AuditLogPage {
  items: AuditLog[];
  total: number;
  limit: number;
  offset: number;
}

export const CLINICAL_DISCLAIMER =
  "AI-assisted decision support only. Not a substitute for professional medical judgment.";

export const PATHOLOGY_LABELS = [
  "Pneumonia",
  "Cardiomegaly",
  "Pleural Effusion",
  "Atelectasis",
  "Edema",
  "Consolidation",
  "Pneumothorax",
  "Nodule/Mass",
  "No Finding",
] as const;
