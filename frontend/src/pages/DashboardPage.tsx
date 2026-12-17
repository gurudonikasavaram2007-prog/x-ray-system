import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, FileCheck2, ScanLine, ShieldCheck, Users } from "lucide-react";
import { patientsApi, studiesApi } from "../api/client";
import { useAuth } from "../hooks/useAuth";
import type { Patient, Study } from "../types";

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [studies, setStudies] = useState<Study[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([patientsApi.list(), studiesApi.list()])
      .then(([p, s]) => {
        setPatients(p);
        setStudies(s);
      })
      .finally(() => setLoading(false));
  }, []);

  const flaggedStudies = studies.filter((s) => s.primary_finding !== "No Finding").length;
  const patientById = new Map(patients.map((p) => [p.id, p]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Radiology Command Center</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Welcome back, {user?.full_name}. Review chest X-ray analyses, Grad-CAM localization, and clinical reports.
          </p>
        </div>
        <Link
          to="/patients"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 transition"
        >
          Manage Patients &amp; Upload CXR
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Registered Patients", value: patients.length, icon: Users, accent: "text-teal-500" },
          { label: "Analyzed CXR Studies", value: studies.length, icon: ScanLine, accent: "text-sky-500" },
          { label: "AI-Flagged Abnormalities", value: flaggedStudies, icon: FileCheck2, accent: "text-rose-500" },
          { label: "Active RBAC Role", value: user?.role.toUpperCase() || "-", icon: ShieldCheck, accent: "text-emerald-500" },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{card.label}</span>
                <Icon className={`h-4 w-4 ${card.accent}`} />
              </div>
              <div className="mt-2 text-2xl font-bold">{loading ? "..." : card.value}</div>
            </div>
          );
        })}
      </div>

      {/* Recent Studies Queue */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Recent Chest X-Ray Studies</h2>
          <Link to="/patients" className="text-xs text-teal-600 dark:text-teal-400 hover:underline">
            View all patients
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
              <tr>
                <th className="text-left px-5 py-2.5">Study</th>
                <th className="text-left px-5 py-2.5">Patient</th>
                <th className="text-left px-5 py-2.5">Modality / View</th>
                <th className="text-left px-5 py-2.5">Primary AI Flag</th>
                <th className="text-right px-5 py-2.5">Confidence</th>
                <th className="text-right px-5 py-2.5">Workspace</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {studies.slice(0, 10).map((s) => {
                const pt = patientById.get(s.patient_id);
                const isNormal = s.primary_finding === "No Finding";
                return (
                  <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3 font-mono text-xs">#{s.id}</td>
                    <td className="px-5 py-3">
                      {pt ? (
                        <Link
                          to={`/patients/${pt.id}`}
                          className="font-medium hover:text-teal-500"
                        >
                          {pt.full_name}{" "}
                          <span className="text-xs text-slate-500">({pt.patient_code})</span>
                        </Link>
                      ) : (
                        `Patient #${s.patient_id}`
                      )}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-500">
                      {s.modality} · {s.view_position}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          isNormal
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                        }`}
                      >
                        {s.primary_finding}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right font-mono">
                      {(s.primary_confidence * 100).toFixed(1)}%
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link
                        to={`/studies/${s.id}`}
                        className="text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline"
                      >
                        Open Viewer →
                      </Link>
                    </td>
                  </tr>
                );
              })}
              {!loading && studies.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                    No studies uploaded yet. Open a patient record to upload a chest X-ray.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
