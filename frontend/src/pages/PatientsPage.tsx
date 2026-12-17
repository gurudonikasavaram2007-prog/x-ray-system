import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Search, UserPlus } from "lucide-react";
import { patientsApi } from "../api/client";
import type { Patient } from "../types";

export const PatientsPage: React.FC = () => {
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
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 transition"
        >
          <UserPlus className="h-4 w-4" />
          Register Patient
        </button>
      </div>

      <form onSubmit={handleSearch} className="flex gap-2 max-w-md">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, MRN, or patient code..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          Search
        </button>
      </form>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
            <tr>
              <th className="text-left px-5 py-2.5">Code</th>
              <th className="text-left px-5 py-2.5">Name</th>
              <th className="text-left px-5 py-2.5">MRN</th>
              <th className="text-left px-5 py-2.5">DOB / Sex</th>
              <th className="text-left px-5 py-2.5">Log Ref (Anonymized)</th>
              <th className="text-right px-5 py-2.5">Record</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {patients.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                <td className="px-5 py-3 font-mono text-xs font-semibold text-teal-600 dark:text-teal-400">
                  {p.patient_code}
                </td>
                <td className="px-5 py-3 font-medium">{p.full_name}</td>
                <td className="px-5 py-3 font-mono text-xs">{p.mrn}</td>
                <td className="px-5 py-3 text-xs text-slate-500">
                  {p.date_of_birth} · {p.sex}
                </td>
                <td className="px-5 py-3 font-mono text-xs text-slate-500">{p.mrn_hash}</td>
                <td className="px-5 py-3 text-right">
                  <Link
                    to={`/patients/${p.id}`}
                    className="text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline"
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
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-xl"
          >
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Plus className="h-4 w-4 text-teal-500" />
              Register New Patient
            </h2>
            {error && (
              <div className="rounded-lg bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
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
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs mb-1">Sex</label>
                <select
                  value={form.sex}
                  onChange={(e) => setForm({ ...form, sex: e.target.value as "M" | "F" | "O" })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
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
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs mb-1">Date of Birth</label>
              <input
                type="date"
                required
                value={form.date_of_birth}
                onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs mb-1">Clinical Notes</label>
              <textarea
                rows={2}
                value={form.clinical_notes}
                onChange={(e) => setForm({ ...form, clinical_notes: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-lg text-xs border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs bg-teal-600 text-white hover:bg-teal-700"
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
