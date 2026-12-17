import React, { useEffect, useState } from "react";
import { CheckCircle2, FileDown, FileText, RefreshCw, Save, ShieldAlert } from "lucide-react";
import { reportsApi } from "../api/client";
import { useAuth } from "../hooks/useAuth";
import type { Report } from "../types";

interface ReportEditorProps {
  studyId: number;
  patientCode: string;
}

export const ReportEditor: React.FC<ReportEditorProps> = ({ studyId, patientCode }) => {
  const { user } = useAuth();
  const canEdit = user?.role === "radiologist" || user?.role === "admin";

  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [extraContext, setExtraContext] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    technique: "",
    clinical_history: "",
    findings: "",
    impression: "",
    recommendations: "",
    change_since_last_visit: "",
  });

  const syncForm = (r: Report) => {
    setReport(r);
    setForm({
      technique: r.technique,
      clinical_history: r.clinical_history,
      findings: r.findings,
      impression: r.impression,
      recommendations: r.recommendations,
      change_since_last_visit: r.change_since_last_visit || "",
    });
  };

  useEffect(() => {
    setLoading(true);
    reportsApi
      .getByStudy(studyId)
      .then(syncForm)
      .catch(() => setReport(null))
      .finally(() => setLoading(false));
  }, [studyId]);

  const handleGenerate = async (force = false) => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const created = await reportsApi.generate(studyId, extraContext, force);
      syncForm(created);
      setMessage(`Report draft v${created.version} generated (${created.generation_mode}).`);
    } catch (err: any) {
      setError(err?.response?.data?.detail || "Failed to generate report.");
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    if (!report) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const updated = await reportsApi.update(report.id, form);
      syncForm(updated);
      setMessage(`Saved revision v${updated.version} as draft.`);
    } catch (err: any) {
      setError(err?.response?.data?.detail || "Failed to save report.");
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async () => {
    if (!report) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const approved = await reportsApi.approve(report.id);
      syncForm(approved);
      setMessage("Report approved and finalized.");
    } catch (err: any) {
      setError(err?.response?.data?.detail || "Failed to approve report.");
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!report) return;
    setBusy(true);
    try {
      await reportsApi.downloadPdf(
        report.id,
        `medvision_${patientCode}_study_${studyId}.pdf`
      );
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-sm text-slate-500">
        Loading clinical report...
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold flex items-center gap-2">
            <FileText className="h-4 w-4 text-teal-500" />
            Structured Clinical Report
          </h3>
          {report && (
            <div className="flex items-center gap-2 mt-1 text-xs">
              <span
                className={`px-2 py-0.5 rounded-full font-semibold uppercase ${
                  report.status === "approved"
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                }`}
              >
                {report.status}
              </span>
              <span className="text-slate-500">
                v{report.version} · mode: {report.generation_mode}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {report && (
            <button
              onClick={handleDownloadPdf}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <FileDown className="h-3.5 w-3.5" />
              Export PDF
            </button>
          )}
          {canEdit && (
            <button
              onClick={() => handleGenerate(Boolean(report))}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50 transition"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
              {report ? "Regenerate AI Draft" : "Generate AI Draft"}
            </button>
          )}
        </div>
      </div>

      {!canEdit && (
        <div className="flex items-center gap-2 rounded-lg bg-slate-100 dark:bg-slate-800/70 px-3 py-2 text-xs text-slate-600 dark:text-slate-300">
          <ShieldAlert className="h-4 w-4 text-amber-500 shrink-0" />
          Read-only view: only Radiologists or Admins may edit or approve radiology reports.
        </div>
      )}

      {message && (
        <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {!report ? (
        <div className="space-y-3 py-4">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No structured report has been drafted for this study yet.
          </p>
          {canEdit && (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-500">
                Optional Clinical Context for Report Draft
              </label>
              <textarea
                rows={2}
                value={extraContext}
                onChange={(e) => setExtraContext(e.target.value)}
                placeholder="e.g., WBC 13.4k, SpO2 93% on room air, productive cough x4 days..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {(
            [
              ["technique", "Technique", 2],
              ["clinical_history", "Clinical History", 2],
              ["findings", "Findings", 4],
              ["impression", "Impression", 3],
              ["recommendations", "Recommendations", 3],
              ["change_since_last_visit", "Change Since Last Visit", 2],
            ] as const
          ).map(([key, label, rows]) => (
            <div key={key}>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                {label}
              </label>
              <textarea
                rows={rows}
                disabled={!canEdit}
                value={form[key]}
                onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 px-3 py-2 text-sm leading-relaxed disabled:opacity-80"
              />
            </div>
          ))}

          {canEdit && (
            <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
              <button
                onClick={handleSave}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <Save className="h-3.5 w-3.5" />
                Save Draft
              </button>
              <button
                onClick={handleApprove}
                disabled={busy || report.status === "approved"}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 transition"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {report.status === "approved" ? "Approved" : "Approve & Finalize"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
