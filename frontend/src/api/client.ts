import axios from "axios";
import type {
  AuditLogPage,
  Patient,
  PatientDetail,
  ProgressionResponse,
  Report,
  Study,
  User,
  Visit,
} from "../types";

const BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api/v1";

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 30000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("medvision_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const authApi = {
  login: async (email: string, password: string) => {
    const { data } = await api.post<{ access_token: string; user: User }>("/auth/login", {
      email,
      password,
    });
    return data;
  },
  me: async () => {
    const { data } = await api.get<User>("/auth/me");
    return data;
  },
  listUsers: async () => {
    const { data } = await api.get<User[]>("/auth/users");
    return data;
  },
};

export const patientsApi = {
  list: async (q?: string) => {
    const { data } = await api.get<Patient[]>("/patients", { params: q ? { q } : undefined });
    return data;
  },
  create: async (payload: {
    mrn: string;
    full_name: string;
    date_of_birth: string;
    sex: "M" | "F" | "O";
    clinical_notes?: string;
  }) => {
    const { data } = await api.post<Patient>("/patients", payload);
    return data;
  },
  get: async (id: number) => {
    const { data } = await api.get<PatientDetail>(`/patients/${id}`);
    return data;
  },
  update: async (
    id: number,
    payload: { full_name?: string; sex?: "M" | "F" | "O"; clinical_notes?: string }
  ) => {
    const { data } = await api.patch<Patient>(`/patients/${id}`, payload);
    return data;
  },
  createVisit: async (
    patientId: number,
    payload: { reason_for_visit: string; clinical_history?: string; visit_date?: string }
  ) => {
    const { data } = await api.post<Visit>(`/patients/${patientId}/visits`, payload);
    return data;
  },
  getProgression: async (patientId: number, upToStudyId?: number) => {
    const { data } = await api.get<ProgressionResponse>(`/patients/${patientId}/progression`, {
      params: upToStudyId ? { up_to_study_id: upToStudyId } : undefined,
    });
    return data;
  },
};

export const studiesApi = {
  list: async (patientId?: number) => {
    const { data } = await api.get<Study[]>("/studies", {
      params: patientId ? { patient_id: patientId } : undefined,
    });
    return data;
  },
  get: async (studyId: number) => {
    const { data } = await api.get<Study>(`/studies/${studyId}`);
    return data;
  },
  upload: async (
    patientId: number,
    visitId: number,
    viewPosition: string,
    file: File,
    onProgress?: (percent: number) => void
  ) => {
    const form = new FormData();
    form.append("patient_id", String(patientId));
    form.append("visit_id", String(visitId));
    form.append("view_position", viewPosition);
    form.append("file", file);
    const { data } = await api.post<Study>("/studies/upload", form, {
      headers: { "Content-Type": "multipart/form-data" },
      onUploadProgress: (evt) => {
        if (onProgress && evt.total) {
          onProgress(Math.round((evt.loaded * 100) / evt.total));
        }
      },
    });
    return data;
  },
  fetchImageBlobUrl: async (
    studyId: number,
    kind: "original" | "processed" | "heatmap",
    label?: string
  ) => {
    const { data } = await api.get<Blob>(`/studies/${studyId}/image/${kind}`, {
      params: kind === "heatmap" && label ? { label } : undefined,
      responseType: "blob",
    });
    return URL.createObjectURL(data);
  },
};

export const reportsApi = {
  getByStudy: async (studyId: number) => {
    const { data } = await api.get<Report>(`/reports/study/${studyId}`);
    return data;
  },
  generate: async (studyId: number, additionalContext?: string, forceRegenerate = false) => {
    const { data } = await api.post<Report>("/reports/generate", {
      study_id: studyId,
      additional_context: additionalContext || null,
      force_regenerate: forceRegenerate,
    });
    return data;
  },
  update: async (
    reportId: number,
    payload: Partial<
      Pick<
        Report,
        | "technique"
        | "clinical_history"
        | "findings"
        | "impression"
        | "recommendations"
        | "change_since_last_visit"
      >
    >
  ) => {
    const { data } = await api.patch<Report>(`/reports/${reportId}`, payload);
    return data;
  },
  approve: async (reportId: number) => {
    const { data } = await api.post<Report>(`/reports/${reportId}/approve`);
    return data;
  },
  downloadPdf: async (reportId: number, filename: string) => {
    const { data } = await api.get<Blob>(`/reports/${reportId}/pdf`, {
      responseType: "blob",
    });
    const url = URL.createObjectURL(data);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};

export const auditApi = {
  list: async (params?: { action?: string; resource_type?: string; limit?: number; offset?: number }) => {
    const { data } = await api.get<AuditLogPage>("/audit", { params });
    return data;
  },
};
