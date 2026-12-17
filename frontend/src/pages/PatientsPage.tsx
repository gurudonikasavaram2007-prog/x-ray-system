import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Search, UploadCloud, UserPlus } from "lucide-react";
import { patientsApi } from "../api/client";
import { useAuth } from "../hooks/useAuth";
import type { Patient } from "../types";

export const PatientsPage: React.FC = () => {
  const { user } = useAuth();
  const canUpload = user?.role === "radiologist" || user?.role === "admin";
  const [patients, setPatients] = useState<Patient[]>([]);
  const [query, setQuery] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    mrn: "",
    full_name: "",
    date_of_birth: "1975-06-15",
    sex: "M" as "M" | "F" | "O",
    clinical_notes: "",
  });

  const load = (q?: string) => {
    patientsApi.list(q).then(setPatients);
  };

  useEffect(() => {
    load();
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    load(query);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await patientsApi.create(form);
      setShowModal(false);
      setForm({ mrn: "", full_name: "", date_of_birth: "1975-06-15", sex: "M", clinical_notes: "" });
      load(query);
    } catch (err: any) {
      setError(err?.response?.data?.detail || "Failed to register patient.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Patient Registry</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Demographics, visit timelines, and longitudinal chest radiograph records.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canUpload && (
            <Link
              to="/upload"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 text-cyan-600 dark:text-cyan-300 text-sm font-medium hover:bg-cyan-500/20 transition"
            >
              <UploadCloud className="h-4 w-4" />
              Upload X-Ray
            </Link>
          )}
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-600 text-white text-sm font-medium hover:bg-cyan-500 shadow-glow transition"
          >
            <UserPlus className="h-4 w-4" />
            Register Patient
          </button>
        </div>
      </div>

      <form onSubmit={handleSearch} className="flex gap-2 max-w-md">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, MRN, or patient code..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 text-sm"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 text-sm font-medium hover:border-cyan-500/50 transition"
        >
          Search
        </button>
      </form>

      <div className="pacs-panel overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50/80 dark:bg-slate-950/60 text-xs uppercase text-slate-500">
            <tr>
              <th className="text-left px-5 py-2.5">Code</th>
              <th className="text-left px-5 py-2.5">Name</th>
              <th className="text-left px-5 py-2.5">MRN</th>
              <th className="text-left px-5 py-2.5">DOB / Sex</th>
              <th className="text-left px-5 py-2.5">Log Ref (Anonymized)</th>
              <th className="text-right px-5 py-2.5">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {patients.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition">
                <td className="px-5 py-3 font-mono text-xs font-semibold text-cyan-600 dark:text-cyan-400">
                  {p.patient_code}
                </td>
                <td className="px-5 py-3 font-medium">{p.full_name}</td>
                <td className="px-5 py-3 font-mono text-xs">{p.mrn}</td>
                <td className="px-5 py-3 text-xs text-slate-500">
                  {p.date_of_birth} · {p.sex}
                </td>
                <td className="px-5 py-3 font-mono text-xs text-slate-500">{p.mrn_hash}</td>
                <td className="px-5 py-3 text-right space-x-3">
                  {canUpload && (
                    <Link
                      to={`/upload?patientId=${p.id}`}
                      className="text-xs font-medium text-slate-500 hover:text-cyan-400"
                    >
                      + X-Ray
                    </Link>
                  )}
                  <Link
                    to={`/patients/${p.id}`}
                    className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
                  >
                    Open Chart →
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md pacs-panel p-6 space-y-4 shadow-2xl"
          >
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Plus className="h-4 w-4 text-cyan-500" />
              Register New Patient
            </h2>
            {error && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                {error}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs mb-1">MRN</label>
                <input
                  required
                  value={form.mrn}
                  onChange={(e) => setForm({ ...form, mrn: e.target.value })}
                  placeholder="MRN-2026-01"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs mb-1">Sex</label>
                <select
                  value={form.sex}
                  onChange={(e) => setForm({ ...form, sex: e.target.value as "M" | "F" | "O" })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                >
                  <option value="M">Male</option>
                  <option value="F">Female</option>
                  <option value="O">Other</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs mb-1">Full Name</label>
              <input
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs mb-1">Date of Birth</label>
              <input
                type="date"
                required
                value={form.date_of_birth}
                onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs mb-1">Clinical Notes</label>
              <textarea
                rows={2}
                value={form.clinical_notes}
                onChange={(e) => setForm({ ...form, clinical_notes: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-cyan-600 text-white hover:bg-cyan-500"
              >
                Save Patient
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
