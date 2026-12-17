import React from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowDownRight, ArrowUpRight, Minus, TrendingUp } from "lucide-react";
import type { ProgressionResponse } from "../types";

const TRACKED_SERIES = [
  { key: "Pneumonia", color: "#f43f5e" },
  { key: "Pleural Effusion", color: "#0ea5e9" },
  { key: "Cardiomegaly", color: "#f59e0b" },
  { key: "Edema", color: "#8b5cf6" },
  { key: "Consolidation", color: "#14b8a6" },
];

export const ProgressionCharts: React.FC<{ data: ProgressionResponse }> = ({ data }) => {
  const chartRows = data.timeline.map((pt, idx) => {
    const row: Record<string, string | number> = {
      visit: `Visit ${idx + 1} (${new Date(pt.date).toLocaleDateString()})`,
    };
    for (const s of TRACKED_SERIES) {
      row[s.key] = Math.round((pt.predictions[s.key] ?? 0) * 100);
    }
    return row;
  });

  return (
    <div className="space-y-5">
      {/* Summary Narrative Card */}
      <div className="rounded-xl border border-teal-200 dark:border-teal-900/60 bg-teal-50/70 dark:bg-teal-950/30 p-4">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-300 mb-1 flex items-center gap-1.5">
          <TrendingUp className="h-4 w-4" />
          Change Since Last Visit
        </h4>
        <p className="text-sm text-slate-800 dark:text-slate-200">{data.summary}</p>
      </div>

      {/* Recharts Confidence Trend */}
      {chartRows.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
          <h4 className="text-sm font-semibold mb-3">
            Longitudinal Confidence Trends (% probability across visits)
          </h4>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartRows} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="visit" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                {TRACKED_SERIES.map((s) => (
                  <Line
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    stroke={s.color}
                    strokeWidth={2.2}
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Per-Pathology Delta Table */}
      {data.deltas.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">
            Interval Delta Comparison (Prior vs. Current)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-4 py-2.5">Pathology</th>
                  <th className="text-right px-4 py-2.5">Prior</th>
                  <th className="text-right px-4 py-2.5">Current</th>
                  <th className="text-right px-4 py-2.5">Delta</th>
                  <th className="text-center px-4 py-2.5">Trend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.deltas.map((d) => (
                  <tr key={d.label} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-medium">{d.label}</td>
                    <td className="px-4 py-2.5 text-right font-mono">
                      {(d.prior_probability * 100).toFixed(1)}%
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono">
                      {(d.current_probability * 100).toFixed(1)}%
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono">
                      {d.delta >= 0 ? "+" : ""}
                      {(d.delta * 100).toFixed(1)}%
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                          d.trend === "worsened"
                            ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                            : d.trend === "improved"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {d.trend === "worsened" && <ArrowUpRight className="h-3 w-3" />}
                        {d.trend === "improved" && <ArrowDownRight className="h-3 w-3" />}
                        {d.trend === "stable" && <Minus className="h-3 w-3" />}
                        {d.trend}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
