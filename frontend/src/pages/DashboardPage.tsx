import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  FileCheck2,
  ScanLine,
  ShieldCheck,
  UploadCloud,
  Users,
} from "lucide-react";
import { patientsApi, studiesApi } from "../api/client";
import { useAuth } from "../hooks/useAuth";
import type { Patient, Study } from "../types";

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const canUpload = user?.role === "radiologist" || user?.role === "admin";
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
      <div className="pacs-panel p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-widest text-cyan-500">
            Thoracic Radiology Intelligence
          </span>
          <h1 className="text-2xl font-bold tracking-tight mt-0.5">Radiology Command Center</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Welcome back, {user?.full_name}. Upload chest radiographs, inspect Grad-CAM heatmaps, and finalize structured reports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {canUpload && (
            <Link
              to="/upload"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-sky-600 hover:from-cyan-500 hover:to-sky-500 text-white text-sm font-semibold shadow-glow transition"
            >
              <UploadCloud className="h-4 w-4" />
              Upload Chest X-Ray
            </Link>
          )}
          <Link
            to="/patients"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-cyan-500/60 text-sm font-medium transition"
          >
            Patient Registry
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Registered Patients", value: patients.length, icon: Users, accent: "text-cyan-500" },
          { label: "Analyzed CXR Studies", value: studies.length, icon: ScanLine, accent: "text-sky-500" },
          { label: "AI-Flagged Abnormalities", value: flaggedStudies, icon: FileCheck2, accent: "text-rose-500" },
          { label: "Active RBAC Role", value: user?.role.toUpperCase() || "-", icon: ShieldCheck, accent: "text-emerald-500" },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="pacs-panel p-4">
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
      <div className="pacs-panel overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Recent Chest X-Ray Studies</h2>
          <Link to="/patients" className="text-xs text-cyan-600 dark:text-cyan-400 hover:underline">
            View all patients
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80 dark:bg-slate-950/60 text-xs uppercase text-slate-500">
              <tr>
                <th className="text-left px-5 py-2.5">Study</th>
                <th className="text-left px-5 py-2.5">Patient</th>
                <th className="text-left px-5 py-2.5">Modality / View</th>
                <th className="text-left px-5 py-2.5">Primary AI Flag</th>
                <th className="text-right px-5 py-2.5">Confidence</th>
                <th className="text-right px-5 py-2.5">Workspace</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {studies.slice(0, 10).map((s) => {
                const pt = patientById.get(s.patient_id);
                const isNormal = s.primary_finding === "No Finding";
                return (
                  <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition">
                    <td className="px-5 py-3 font-mono text-xs text-cyan-500">#{s.id}</td>
                    <td className="px-5 py-3">
                      {pt ? (
                        <Link to={`/patients/${pt.id}`} className="font-medium hover:text-cyan-400">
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
                        className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          isNormal
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                            : "bg-rose-500/15 text-rose-600 dark:text-rose-300"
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
                        className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
                      >
                        Open PACS Viewer →
                      </Link>
                    </td>
                  </tr>
                );
              })}
              {!loading && studies.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                    No studies uploaded yet. Click Upload Chest X-Ray to analyze your first radiograph.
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
