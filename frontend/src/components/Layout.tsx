import React from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
  UploadCloud,
  Users,
} from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { useTheme } from "../hooks/useTheme";
import { CLINICAL_DISCLAIMER } from "../types";

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth();
  const { dark, toggleTheme } = useTheme();
  const location = useLocation();
  const canUpload = user?.role === "radiologist" || user?.role === "admin";

  const navItems = [
    { to: "/", label: "Dashboard", icon: LayoutDashboard },
    ...(canUpload ? [{ to: "/upload", label: "Upload X-Ray", icon: UploadCloud }] : []),
    { to: "/patients", label: "Patients", icon: Users },
    ...(user?.role === "admin" || user?.role === "radiologist"
      ? [{ to: "/audit", label: "Audit Log", icon: ShieldCheck }]
      : []),
  ];

  return (
    <div className="relative min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 hidden dark:block"
        style={{
          background:
            "radial-gradient(ellipse at top, rgba(8, 145, 178, 0.16), transparent 58%)",
        }}
      />
      {/* Persistent Top PACS Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-slate-950/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2.5 font-semibold tracking-tight group">
              <span className="h-9 w-9 rounded-xl bg-gradient-to-br from-cyan-500 to-sky-600 text-white flex items-center justify-center shadow-glow group-hover:scale-105 transition-transform">
                <Activity className="h-5 w-5" />
              </span>
              <div className="leading-tight">
                <span className="text-base font-bold">
                  MedVision <span className="text-cyan-500 dark:text-cyan-400">AI</span>
                </span>
                <span className="hidden lg:block text-[10px] uppercase tracking-widest text-slate-400">
                  PACS Workstation
                </span>
              </div>
            </Link>

            <nav className="hidden md:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  item.to === "/"
                    ? location.pathname === "/"
                    : location.pathname.startsWith(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium transition ${
                      active
                        ? "bg-cyan-50 text-cyan-700 border border-cyan-200/70 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30"
                        : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70 border border-transparent"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            {canUpload && location.pathname !== "/upload" && (
              <Link
                to="/upload"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white shadow-glow transition"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                New X-Ray
              </Link>
            )}

            <button
              onClick={toggleTheme}
              aria-label="Toggle color mode"
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              title={dark ? "Switch to light mode" : "Switch to dark mode"}
            >
              {dark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>

            {user && (
              <div className="flex items-center gap-3 pl-2.5 border-l border-slate-200 dark:border-slate-800">
                <div className="hidden sm:block text-right">
                  <div className="text-xs font-medium leading-tight">{user.full_name}</div>
                  <div className="text-[10px] uppercase tracking-wider text-cyan-600 dark:text-cyan-400 font-semibold">
                    {user.role}
                  </div>
                </div>
                <button
                  onClick={logout}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-800 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 transition"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Tablet/Mobile Quick Nav */}
        <div className="md:hidden border-t border-slate-200/70 dark:border-slate-800/70 px-4 py-2 flex items-center gap-2 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.to === "/" ? location.pathname === "/" : location.pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                  active
                    ? "bg-cyan-500/15 text-cyan-600 dark:text-cyan-300"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </header>

      {/* Main Workspace */}
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">{children}</main>

      {/* Mandatory Persistent Clinical Disclaimer Footer */}
      <footer className="relative z-10 border-t border-amber-200/80 dark:border-amber-900/50 bg-amber-50/90 dark:bg-amber-950/25 backdrop-blur py-2.5 px-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>{CLINICAL_DISCLAIMER}</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
            <ClipboardList className="h-3.5 w-3.5" />
            <span>Research &amp; decision support only · PHI-anonymized audit trail</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
