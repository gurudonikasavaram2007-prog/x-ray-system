import React, { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { auditApi } from "../api/client";
import type { AuditLog } from "../types";

export const AuditLogPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [actionFilter, setActionFilter] = useState("");

  const load = (action?: string) => {
    auditApi
      .list({ action: action || undefined, limit: 100 })
      .then((res) => {
        setLogs(res.items);
        setTotal(res.total);
      });
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-teal-500" />
            Immutable Clinical Audit Trail
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            PHI-anonymized log of every X-ray inference, report generation, edit, approval, and PDF export ({total} events).
          </p>
        </div>

        <select
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            load(e.target.value);
          }}
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
        >
          <option value="">All Actions</option>
          <option value="STUDY_ANALYZED">STUDY_ANALYZED</option>
          <option value="REPORT_GENERATED">REPORT_GENERATED</option>
          <option value="REPORT_EDITED">REPORT_EDITED</option>
          <option value="REPORT_APPROVED">REPORT_APPROVED</option>
          <option value="REPORT_PDF_EXPORTED">REPORT_PDF_EXPORTED</option>
          <option value="PATIENT_REGISTERED">PATIENT_REGISTERED</option>
          <option value="USER_LOGIN">USER_LOGIN</option>
        </select>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 uppercase text-slate-500">
              <tr>
                <th className="text-left px-4 py-2.5">Timestamp (UTC)</th>
                <th className="text-left px-4 py-2.5">Action</th>
                <th className="text-left px-4 py-2.5">Actor Role</th>
                <th className="text-left px-4 py-2.5">Resource</th>
                <th className="text-left px-4 py-2.5">Patient Ref (Hashed)</th>
                <th className="text-left px-4 py-2.5">Metadata</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {logs.map((entry) => (
                <tr key={entry.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-2.5 font-mono text-slate-500">
                    {new Date(entry.created_at).toISOString()}
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-teal-600 dark:text-teal-400">
                    {entry.action}
                  </td>
                  <td className="px-4 py-2.5 uppercase">{entry.actor_role}</td>
                  <td className="px-4 py-2.5 font-mono">
                    {entry.resource_type}#{entry.resource_id}
                  </td>
                  <td className="px-4 py-2.5 font-mono">{entry.patient_ref || "-"}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-500 max-w-md truncate">
                    {JSON.stringify(entry.details_json)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
