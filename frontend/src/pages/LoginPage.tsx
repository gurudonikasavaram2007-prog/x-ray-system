import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Activity, AlertTriangle, Lock, Mail } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { CLINICAL_DISCLAIMER } from "../types";

const DEMO_ACCOUNTS = [
  { label: "Radiologist", email: "radiologist@medvision.ai", pass: "RadioPass123!" },
  { label: "Physician", email: "physician@medvision.ai", pass: "PhysicianPass123!" },
  { label: "Admin", email: "admin@medvision.ai", pass: "AdminPass123!" },
];

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("radiologist@medvision.ai");
  const [password, setPassword] = useState("RadioPass123!");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      navigate("/");
    } catch (err: any) {
      setError(err?.response?.data?.detail || "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-center items-center px-4 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 hidden dark:block"
        style={{
          background:
            "radial-gradient(ellipse at top, rgba(8, 145, 178, 0.18), transparent 58%)",
        }}
      />
      <div className="relative z-10 w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-gradient-to-br from-cyan-500 to-sky-600 text-white flex items-center justify-center shadow-glow">
            <Activity className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            MedVision <span className="text-cyan-500">AI</span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            PACS Chest X-Ray Workstation &amp; Clinical Reporting
          </p>
        </div>

        <div className="pacs-panel p-6 space-y-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Clinical Email
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-sm"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-sky-600 hover:from-cyan-500 hover:to-sky-500 text-white text-sm font-semibold shadow-glow transition disabled:opacity-50"
            >
              {submitting ? "Signing in..." : "Sign in to Clinical Workspace"}
            </button>
          </form>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="text-[11px] uppercase tracking-wider text-slate-500 mb-2 font-semibold">
              Demo Role Quick-Fill
            </div>
            <div className="grid grid-cols-3 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.label}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.pass);
                  }}
                  className="px-2 py-1.5 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 hover:border-cyan-500 hover:text-cyan-400 transition"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2 text-xs text-amber-700 dark:text-amber-300 text-center">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{CLINICAL_DISCLAIMER}</span>
        </div>
      </div>
    </div>
  );
};
