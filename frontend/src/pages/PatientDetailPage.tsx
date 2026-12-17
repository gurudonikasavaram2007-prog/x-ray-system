import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Activity,
  CalendarPlus,
  Edit3,
  FileImage,
  Loader2,
  ScanLine,
  Stethoscope,
  TrendingUp,
  UploadCloud,
} from "lucide-react";
import { patientsApi, studiesApi } from "../api/client";
import { ProgressionCharts } from "../components/ProgressionCharts";
import { useAuth } from "../hooks/useAuth";
import type { PatientDetail, ProgressionResponse, Study } from "../types";

function computeAge(dobStr: string): number {
  const dob = new Date(dobStr);
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
    age--;
  }
  return age;
}

const StudyThumbnail: React.FC<{ studyId: number }> = ({ studyId }) => {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let blobUrl: string | null = null;
    studiesApi.fetchImageBlobUrl(studyId, "processed").then((u) => {
      if (!active) {
        URL.revokeObjectURL(u);
        return;
      }
      blobUrl = u;
      setUrl(u);
    });
    return () => {
      active = false;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [studyId]);

  return (
    <div className="h-16 w-16 rounded-xl bg-black border border-slate-800 overflow-hidden flex items-center justify-center shrink-0">
      {url ? (
        <img src={url} alt={`Study #${studyId}`} className="h-full w-full object-cover" />
      ) : (
        <FileImage className="h-5 w-5 text-slate-500" />
      )}
    </div>
  );
};

export const PatientDetailPage: React.FC = () => {
  const { id } = useParams();
  const patientId = Number(id);
  const navigate = useNavigate();
  const { user } = useAuth();
  const canUpload = user?.role === "radiologist" || user?.role === "admin";

  const [patient, setPatient] = useState<PatientDetail | null>(null);
  const [studies, setStudies] = useState<Study[]>([]);
  const [progression, setProgression] = useState<ProgressionResponse | null>(null);
  const [tab, setTab] = useState<"studies" | "progression">("studies");

  // Edit patient modal
  const [editingPatient, setEditingPatient] = useState(false);
  const [editForm, setEditForm] = useState({
    full_name: "",
    sex: "M" as "M" | "F" | "O",
    clinical_notes: "",
  });

  // New visit + upload state
  const [visitReason, setVisitReason] = useState("");
  const [visitHistory, setVisitHistory] = useState("");
  const [selectedVisitId, setSelectedVisitId] = useState<number | "">("");
  const [viewPosition, setViewPosition] = useState("PA");
  const [file, setFile] = useState<File | null>(null);
  const [uploadPct, setUploadPct] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
    const [p, s, prog] = await Promise.all([
      patientsApi.get(patientId),
      studiesApi.list(patientId),
      patientsApi.getProgression(patientId),
    ]);
    setPatient(p);
    setStudies(s);
    setProgression(prog);
    setEditForm({
      full_name: p.full_name,
      sex: p.sex,
      clinical_notes: p.clinical_notes || "",
    });
    if (p.visits.length > 0 && !selectedVisitId) {
      setSelectedVisitId(p.visits[0].id);
    }
  };

  useEffect(() => {
    loadAll();
  }, [patientId]);

  const handleSavePatient = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await patientsApi.update(patientId, editForm);
      setEditingPatient(false);
      await loadAll();
    } catch (err: any) {
      setError(err?.response?.data?.detail || "Failed to update patient details.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitReason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const v = await patientsApi.createVisit(patientId, {
        reason_for_visit: visitReason,
        clinical_history: visitHistory || undefined,
      });
      setVisitReason("");
      setVisitHistory("");
      setSelectedVisitId(v.id);
      await loadAll();
    } catch (err: any) {
      setError(err?.response?.data?.detail || "Failed to add visit.");
    } finally {
      setBusy(false);
    }
  };

  const handleUploadStudy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !selectedVisitId) return;
    setBusy(true);
    setUploadPct(0);
    setError(null);
    try {
      const study = await studiesApi.upload(
        patientId,
        Number(selectedVisitId),
        viewPosition,
        file,
        setUploadPct
      );
      navigate(`/studies/${study.id}`);
    } catch (err: any) {
      setError(err?.response?.data?.detail || "Upload & AI inference failed.");
    } finally {
      setBusy(false);
    }
  };

  if (!patient) {
    return <div className="text-sm text-slate-500">Loading patient chart...</div>;
  }

  const latestStudy = studies[0];

  return (
    <div className="space-y-6">
      {/* Enhanced Clinical Patient Summary Card */}
      <div className="pacs-panel p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-semibold bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border border-cyan-500/30">
                {patient.patient_code}
              </span>
              <h1 className="text-2xl font-bold tracking-tight">{patient.full_name}</h1>
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                {computeAge(patient.date_of_birth)} yrs ·{" "}
                {patient.sex === "M" ? "Male" : patient.sex === "F" ? "Female" : "Other"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>
                MRN: <strong className="font-mono text-slate-700 dark:text-slate-200">{patient.mrn}</strong>
              </span>
              <span>DOB: {patient.date_of_birth}</span>
              <span>
                Anonymized Ref: <span className="font-mono">{patient.mrn_hash}</span>
              </span>
            </div>

            {patient.clinical_notes && (
              <div className="inline-flex items-start gap-2 rounded-xl bg-slate-100/80 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 px-3 py-2 text-xs text-slate-700 dark:text-slate-300 max-w-2xl">
                <Stethoscope className="h-3.5 w-3.5 text-cyan-500 mt-0.5 shrink-0" />
                <span>{patient.clinical_notes}</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setEditingPatient(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 hover:border-cyan-500/60 transition"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Patient Details
            </button>

            {canUpload && (
              <Link
                to={`/upload?patientId=${patient.id}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white shadow-glow transition"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                Guided Upload X-Ray
              </Link>
            )}
          </div>
        </div>

        {/* Clinical KPI Strip + Tab Switcher */}
        <div className="pt-4 border-t border-slate-200/70 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100/80 dark:bg-slate-950/60">
              <CalendarPlus className="h-3.5 w-3.5 text-cyan-500" />
              <span className="text-slate-500">Visits:</span>
              <span className="font-semibold">{patient.visits.length}</span>
            </div>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100/80 dark:bg-slate-950/60">
              <ScanLine className="h-3.5 w-3.5 text-sky-500" />
              <span className="text-slate-500">CXR Studies:</span>
              <span className="font-semibold">{studies.length}</span>
            </div>
            {latestStudy && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100/80 dark:bg-slate-950/60">
                <Activity className="h-3.5 w-3.5 text-rose-500" />
                <span className="text-slate-500">Latest AI Flag:</span>
                <span
                  className={`font-semibold ${latestStudy.primary_finding === "No Finding"
                      ? "text-emerald-500"
                      : "text-rose-500"
                    }`}
                >
                  {latestStudy.primary_finding} ({(latestStudy.primary_confidence * 100).toFixed(0)}%)
                </span>
              </div>
            )}
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-950 p-1 text-xs font-medium border border-slate-200 dark:border-slate-800">
            <button
              onClick={() => setTab("studies")}
              className={`px-3.5 py-1.5 rounded-lg transition ${tab === "studies"
                  ? "bg-cyan-600 text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-300"
                }`}
            >
              Visits &amp; Studies ({studies.length})
            </button>
            <button
              onClick={() => setTab("progression")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition ${tab === "progression"
                  ? "bg-cyan-600 text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-300"
                }`}
            >
              <TrendingUp className="h-3.5 w-3.5" />
              Disease Progression
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 px-4 py-2.5 text-xs text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}

      {tab === "progression" && progression ? (
        <ProgressionCharts data={progression} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Quick Visit + Inline X-Ray Upload */}
          <div className="space-y-5">
            <form onSubmit={handleCreateVisit} className="pacs-panel p-4 space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <CalendarPlus className="h-4 w-4 text-cyan-500" />
                Record Clinical Visit
              </h3>
              <input
                required
                value={visitReason}
                onChange={(e) => setVisitReason(e.target.value)}
                placeholder="Reason for visit (e.g., Follow-up dyspnea)"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-sm"
              />
              <textarea
                rows={2}
                value={visitHistory}
                onChange={(e) => setVisitHistory(e.target.value)}
                placeholder="Clinical history / vitals..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2 rounded-xl text-xs font-medium bg-slate-900 dark:bg-slate-800 text-white hover:bg-slate-700 transition"
              >
                Add Visit
              </button>
            </form>

            {canUpload && (
              <form onSubmit={handleUploadStudy} className="pacs-panel p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold flex items-center gap-1.5">
                    <UploadCloud className="h-4 w-4 text-cyan-500" />
                    Quick Upload Chest X-Ray
                  </h3>
                  <Link
                    to={`/upload?patientId=${patient.id}`}
                    className="text-[11px] text-cyan-500 hover:underline"
                  >
                    Full wizard →
                  </Link>
                </div>
                <select
                  required
                  value={selectedVisitId}
                  onChange={(e) => setSelectedVisitId(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-sm"
                >
                  <option value="">Select a visit...</option>
                  {patient.visits.map((v) => (
                    <option key={v.id} value={v.id}>
                      {new Date(v.visit_date).toLocaleDateString()} — {v.reason_for_visit}
                    </option>
                  ))}
                </select>
                <select
                  value={viewPosition}
                  onChange={(e) => setViewPosition(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-sm"
                >
                  <option value="PA">PA View</option>
                  <option value="AP">AP View</option>
                  <option value="LATERAL">Lateral View</option>
                </select>
                <input
                  type="file"
                  required
                  accept=".dcm,.dicom,.png,.jpg,.jpeg"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:bg-cyan-600 file:text-white hover:file:bg-cyan-500"
                />
                {busy && uploadPct > 0 && (
                  <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-cyan-500 transition-all"
                      style={{ width: `${uploadPct}%` }}
                    />
                  </div>
                )}
                <button
                  type="submit"
                  disabled={busy || !file || !selectedVisitId}
                  className="w-full py-2.5 rounded-xl text-xs font-semibold bg-cyan-600 text-white hover:bg-cyan-500 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 transition"
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {busy ? "Running DenseNet121 + Grad-CAM..." : "Upload & Run AI Analysis"}
                </button>
              </form>
            )}
          </div>

          {/* Right: Studies with Thumbnails & Visit Timeline */}
          <div className="lg:col-span-2 space-y-5">
            <div className="pacs-panel p-5">
              <h3 className="text-sm font-semibold mb-3">Imaging Studies (Click to Open PACS Viewer)</h3>
              <div className="space-y-3">
                {studies.map((s) => (
                  <Link
                    key={s.id}
                    to={`/studies/${s.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-cyan-500/70 bg-slate-50/50 dark:bg-slate-950/40 transition group"
                  >
                    <div className="flex items-center gap-3.5">
                      <StudyThumbnail studyId={s.id} />
                      <div>
                        <div className="text-sm font-semibold group-hover:text-cyan-400 transition">
                          Study #{s.id} · {s.modality} ({s.view_position})
                        </div>
                        <div className="text-xs text-slate-500">
                          {new Date(s.created_at).toLocaleString()} · {s.original_filename}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                          {s.model_version}
                        </div>
                      </div>
                    </div>
                    <div className="text-right space-y-1">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium ${s.primary_finding === "No Finding"
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                            : "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                          }`}
                      >
                        {s.primary_finding} ({(s.primary_confidence * 100).toFixed(0)}%)
                      </span>
                      <div className="text-xs text-cyan-600 dark:text-cyan-400 font-medium">
                        Open PACS Viewer →
                      </div>
                    </div>
                  </Link>
                ))}
                {studies.length === 0 && (
                  <p className="text-sm text-slate-500 py-4 text-center">
                    No chest X-ray studies uploaded for this patient yet.
                  </p>
                )}
              </div>
            </div>

            <div className="pacs-panel p-5">
              <h3 className="text-sm font-semibold mb-3">Clinical Visit History</h3>
              <div className="space-y-3">
                {patient.visits.map((v, idx) => (
                  <div
                    key={v.id}
                    className="relative pl-5 pb-2 border-l-2 border-cyan-500/40 last:border-l-transparent"
                  >
                    <span className="absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full bg-cyan-500" />
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800/80 text-sm">
                      <div className="flex flex-wrap justify-between gap-2">
                        <span className="font-medium">
                          #{patient.visits.length - idx} · {v.reason_for_visit}
                        </span>
                        <span className="text-xs font-mono text-slate-500">
                          {new Date(v.visit_date).toLocaleDateString()}
                        </span>
                      </div>
                      {v.clinical_history && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          {v.clinical_history}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Patient Modal */}
      {editingPatient && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePatient}
            className="w-full max-w-md pacs-panel p-6 space-y-4 shadow-2xl"
          >
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Edit3 className="h-4 w-4 text-cyan-500" />
              Edit Patient Details ({patient.patient_code})
            </h2>
            <div>
              <label className="block text-xs mb-1 text-slate-400">Full Name</label>
              <input
                required
                value={editForm.full_name}
                onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs mb-1 text-slate-400">Sex</label>
              <select
                value={editForm.sex}
                onChange={(e) =>
                  setEditForm({ ...editForm, sex: e.target.value as "M" | "F" | "O" })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="M">Male</option>
                <option value="F">Female</option>
                <option value="O">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs mb-1 text-slate-400">Clinical Notes</label>
              <textarea
                rows={3}
                value={editForm.clinical_notes}
                onChange={(e) => setEditForm({ ...editForm, clinical_notes: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingPatient(false)}
                className="px-4 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
