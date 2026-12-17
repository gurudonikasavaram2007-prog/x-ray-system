import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CalendarPlus, UploadCloud } from "lucide-react";
import { patientsApi, studiesApi } from "../api/client";
import { ProgressionCharts } from "../components/ProgressionCharts";
import { useAuth } from "../hooks/useAuth";
import type { PatientDetail, ProgressionResponse, Study } from "../types";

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

  // New visit + upload state
  const [visitReason, setVisitReason] = useState("");
  const [visitHistory, setVisitHistory] = useState("");
  const [selectedVisitId, setSelectedVisitId] = useState<number | "">("");
  const [viewPosition, setViewPosition] = useState("PA");
  const [file, setFile] = useState<File | null>(null);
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
    if (p.visits.length > 0 && !selectedVisitId) {
      setSelectedVisitId(p.visits[0].id);
    }
  };

  useEffect(() => {
    loadAll();
  }, [patientId]);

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
    setError(null);
    try {
      const study = await studiesApi.upload(patientId, Number(selectedVisitId), viewPosition, file);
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

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
              {patient.patient_code}
            </span>
            <h1 className="text-xl font-bold">{patient.full_name}</h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            MRN: {patient.mrn} · DOB: {patient.date_of_birth} · Sex: {patient.sex} · Log Ref:{" "}
            <span className="font-mono">{patient.mrn_hash}</span>
          </p>
          {patient.clinical_notes && (
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">
              {patient.clinical_notes}
            </p>
          )}
        </div>

        <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1 text-xs font-medium">
          <button
            onClick={() => setTab("studies")}
            className={`px-3 py-1.5 rounded-md transition ${
              tab === "studies"
                ? "bg-teal-600 text-white"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            Visits &amp; Studies ({studies.length})
          </button>
          <button
            onClick={() => setTab("progression")}
            className={`px-3 py-1.5 rounded-md transition ${
              tab === "progression"
                ? "bg-teal-600 text-white"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            Disease Progression
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 px-4 py-2.5 text-xs text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}

      {tab === "progression" && progression ? (
        <ProgressionCharts data={progression} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: New Visit + Upload CXR */}
          <div className="space-y-5">
            <form
              onSubmit={handleCreateVisit}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-sm"
            >
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <CalendarPlus className="h-4 w-4 text-teal-500" />
                Record Clinical Visit
              </h3>
              <input
                required
                value={visitReason}
                onChange={(e) => setVisitReason(e.target.value)}
                placeholder="Reason for visit (e.g., Follow-up dyspnea)"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <textarea
                rows={2}
                value={visitHistory}
                onChange={(e) => setVisitHistory(e.target.value)}
                placeholder="Clinical history / vitals..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-slate-700 text-white hover:bg-slate-800 transition"
              >
                Add Visit
              </button>
            </form>

            {canUpload && (
              <form
                onSubmit={handleUploadStudy}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-sm"
              >
                <h3 className="text-sm font-semibold flex items-center gap-1.5">
                  <UploadCloud className="h-4 w-4 text-teal-500" />
                  Upload &amp; Analyze Chest X-Ray
                </h3>
                <select
                  required
                  value={selectedVisitId}
                  onChange={(e) => setSelectedVisitId(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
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
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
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
                  className="w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-teal-600 file:text-white hover:file:bg-teal-700"
                />
                <button
                  type="submit"
                  disabled={busy || !file || !selectedVisitId}
                  className="w-full py-2.5 rounded-lg text-xs font-medium bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50 transition"
                >
                  {busy ? "Running DenseNet121 + Grad-CAM..." : "Upload & Run AI Analysis"}
                </button>
              </form>
            )}
          </div>

          {/* Right: Studies & Visit Timeline */}
          <div className="lg:col-span-2 space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
              <h3 className="text-sm font-semibold mb-3">Imaging Studies</h3>
              <div className="space-y-2.5">
                {studies.map((s) => (
                  <Link
                    key={s.id}
                    to={`/studies/${s.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-teal-500 transition"
                  >
                    <div>
                      <div className="text-sm font-medium">
                        Study #{s.id} · {s.modality} ({s.view_position})
                      </div>
                      <div className="text-xs text-slate-500">
                        {new Date(s.created_at).toLocaleString()} · {s.original_filename}
                      </div>
                    </div>
                    <div className="text-right">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          s.primary_finding === "No Finding"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                        }`}
                      >
                        {s.primary_finding} ({(s.primary_confidence * 100).toFixed(0)}%)
                      </span>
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

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
              <h3 className="text-sm font-semibold mb-3">Clinical Visit History</h3>
              <div className="space-y-2">
                {patient.visits.map((v) => (
                  <div
                    key={v.id}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-sm"
                  >
                    <div className="flex justify-between">
                      <span className="font-medium">{v.reason_for_visit}</span>
                      <span className="text-xs text-slate-500">
                        {new Date(v.visit_date).toLocaleDateString()}
                      </span>
                    </div>
                    {v.clinical_history && (
                      <p className="text-xs text-slate-500 mt-1">{v.clinical_history}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
