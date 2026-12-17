import React from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Sparkles } from "lucide-react";
import { CLINICAL_DISCLAIMER, type Study } from "../types";

interface FindingsPanelProps {
  study: Study;
  selectedLabel: string;
  onSelectLabel: (label: string) => void;
}

export const FindingsPanel: React.FC<FindingsPanelProps> = ({
  study,
  selectedLabel,
  onSelectLabel,
}) => {
  const entries = Object.entries(study.predictions_json || {}).sort((a, b) => b[1] - a[1]);

  return (
    <div className="pacs-panel p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-cyan-500" />
            DenseNet121 Pathology Confidence
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Click any finding to update the Grad-CAM localization heatmap
          </p>
        </div>
        <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
          {study.model_version}
        </span>
      </div>

      <div className="space-y-1.5">
        {entries.map(([label, prob]) => {
          const pct = Math.round(prob * 100);
          const isAlert = label !== "No Finding" && prob >= 0.5;
          const isSelected = selectedLabel === label;
          return (
            <button
              key={label}
              onClick={() => onSelectLabel(label)}
              className={`w-full text-left p-2.5 rounded-xl border transition ${
                isSelected
                  ? "border-cyan-500/70 bg-cyan-500/10"
                  : "border-transparent hover:bg-slate-100/70 dark:hover:bg-slate-800/60"
              }`}
            >
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-medium flex items-center gap-1.5">
                  {isAlert ? (
                    <AlertCircle className="h-3.5 w-3.5 text-rose-500" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 text-cyan-500" />
                  )}
                  {label}
                </span>
                <span
                  className={`font-mono font-semibold ${
                    isAlert ? "text-rose-500" : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {pct}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    isAlert
                      ? "bg-rose-500"
                      : label === "No Finding"
                      ? "bg-emerald-500"
                      : "bg-cyan-500"
                  }`}
                  style={{ width: `${Math.max(2, pct)}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>

      <div className="rounded-xl border border-amber-300/60 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200 flex items-center gap-2">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
        <span>{CLINICAL_DISCLAIMER}</span>
      </div>
    </div>
  );
};
