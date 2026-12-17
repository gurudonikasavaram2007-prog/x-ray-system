import React, { useEffect, useRef, useState } from "react";
import {
  Columns2,
  Contrast,
  Eye,
  EyeOff,
  Flame,
  Layers,
  RotateCcw,
  SunMedium,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { studiesApi } from "../api/client";
import { PATHOLOGY_LABELS, type Study } from "../types";

interface XrayViewerProps {
  study: Study;
  selectedLabel: string;
  onSelectLabel: (label: string) => void;
}

export const XrayViewer: React.FC<XrayViewerProps> = ({
  study,
  selectedLabel,
  onSelectLabel,
}) => {
  const [layoutMode, setLayoutMode] = useState<"side-by-side" | "overlay">("side-by-side");
  const [imageMode, setImageMode] = useState<"processed" | "original">("processed");
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [heatmapOpacity, setHeatmapOpacity] = useState(0.7);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(105);
  const [invert, setInvert] = useState(false);

  const [baseUrl, setBaseUrl] = useState<string | null>(null);
  const [heatmapUrl, setHeatmapUrl] = useState<string | null>(null);
  const [loadingImg, setLoadingImg] = useState(false);

  const dragging = useRef(false);
  const dragStart = useRef({ x: 0, y: 0 });

  useEffect(() => {
    let active = true;
    let currentUrl: string | null = null;
    setLoadingImg(true);
    studiesApi
      .fetchImageBlobUrl(study.id, imageMode)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        currentUrl = url;
        setBaseUrl(url);
      })
      .finally(() => {
        if (active) setLoadingImg(false);
      });

    return () => {
      active = false;
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [study.id, imageMode]);

  useEffect(() => {
    if (!showHeatmap && layoutMode === "overlay") return;
    let active = true;
    let currentUrl: string | null = null;
    studiesApi
      .fetchImageBlobUrl(study.id, "heatmap", selectedLabel)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        currentUrl = url;
        setHeatmapUrl(url);
      })
      .catch(() => {
        if (active) setHeatmapUrl(null);
      });

    return () => {
      active = false;
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [study.id, showHeatmap, layoutMode, selectedLabel]);

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setBrightness(100);
    setContrast(105);
    setInvert(false);
  };

  const transformStyle: React.CSSProperties = {
    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
    filter: `brightness(${brightness}%) contrast(${contrast}%) ${invert ? "invert(1)" : ""}`,
  };

  const bindPanZoom = {
    onWheel: (e: React.WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.15 : -0.15;
      setZoom((z) => Math.min(4, Math.max(1, +(z + delta).toFixed(2))));
    },
    onPointerDown: (e: React.PointerEvent) => {
      dragging.current = true;
      dragStart.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!dragging.current) return;
      setPan({ x: e.clientX - dragStart.current.x, y: e.clientY - dragStart.current.y });
    },
    onPointerUp: () => {
      dragging.current = false;
    },
    onPointerLeave: () => {
      dragging.current = false;
    },
  };

  return (
    <div className="pacs-panel overflow-hidden">
      {/* PACS Toolbar */}
      <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* Side-by-Side vs Overlay Layout Toggle */}
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-950 p-0.5 text-xs font-medium border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setLayoutMode("side-by-side")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition ${
                layoutMode === "side-by-side"
                  ? "bg-cyan-600 text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-300"
              }`}
              title="Side-by-side Original/CLAHE & AI Heatmap"
            >
              <Columns2 className="h-3.5 w-3.5" />
              Side-by-Side
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode("overlay")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition ${
                layoutMode === "overlay"
                  ? "bg-cyan-600 text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-300"
              }`}
              title="Single blended overlay view"
            >
              <Layers className="h-3.5 w-3.5" />
              Overlay
            </button>
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-950 p-0.5 text-xs font-medium border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setImageMode("processed")}
              className={`px-2.5 py-1 rounded-lg transition ${
                imageMode === "processed"
                  ? "bg-cyan-600 text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              CLAHE
            </button>
            <button
              type="button"
              onClick={() => setImageMode("original")}
              className={`px-2.5 py-1 rounded-lg transition ${
                imageMode === "original"
                  ? "bg-cyan-600 text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              Original
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowHeatmap((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
              showHeatmap
                ? "border-cyan-500/50 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300"
                : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            }`}
          >
            {showHeatmap ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            Grad-CAM
          </button>

          <select
            aria-label="Grad-CAM target finding"
            value={selectedLabel}
            onChange={(e) => onSelectLabel(e.target.value)}
            className="text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5"
          >
            {PATHOLOGY_LABELS.map((lbl) => (
              <option key={lbl} value={lbl}>
                {lbl} ({((study.predictions_json[lbl] ?? 0) * 100).toFixed(0)}%)
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)))}
            className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="text-xs font-mono w-11 text-center">{zoom.toFixed(2)}x</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))}
            className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setInvert((v) => !v)}
            className={`px-2.5 py-1.5 rounded-xl text-xs border transition ${
              invert
                ? "border-cyan-500 bg-cyan-500/15 text-cyan-400"
                : "border-slate-200 dark:border-slate-700"
            }`}
            title="Invert grayscale"
          >
            Invert
          </button>
          <button
            type="button"
            onClick={resetView}
            className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Reset zoom, pan & windowing"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Viewport */}
      {layoutMode === "side-by-side" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-800 bg-black">
          {/* Left Pane: Radiograph */}
          <div
            {...bindPanZoom}
            className="relative h-[390px] flex items-center justify-center overflow-hidden select-none cursor-grab active:cursor-grabbing"
          >
            <span className="absolute top-2.5 left-3 z-10 px-2 py-0.5 rounded-md bg-slate-950/80 border border-slate-800 text-[10px] font-mono uppercase text-slate-300">
              {imageMode === "processed" ? "CLAHE Radiograph" : "Original Radiograph"}
            </span>
            {loadingImg && !baseUrl && (
              <div className="text-xs text-slate-400">Loading radiograph...</div>
            )}
            {baseUrl && (
              <img
                src={baseUrl}
                alt="Chest X-Ray"
                draggable={false}
                style={transformStyle}
                className="max-h-[360px] w-auto object-contain transition-transform duration-75"
              />
            )}
          </div>

          {/* Right Pane: AI Grad-CAM Heatmap Overlay */}
          <div
            {...bindPanZoom}
            className="relative h-[390px] flex items-center justify-center overflow-hidden select-none cursor-grab active:cursor-grabbing"
          >
            <span className="absolute top-2.5 left-3 z-10 px-2 py-0.5 rounded-md bg-slate-950/80 border border-cyan-500/40 text-[10px] font-mono uppercase text-cyan-300">
              AI Grad-CAM · {selectedLabel}
            </span>
            {baseUrl && (
              <div
                className="relative transition-transform duration-75"
                style={transformStyle}
              >
                <img
                  src={baseUrl}
                  alt="Base Radiograph"
                  draggable={false}
                  className="max-h-[360px] w-auto object-contain"
                />
                {showHeatmap && heatmapUrl && (
                  <img
                    src={heatmapUrl}
                    alt={`Grad-CAM overlay for ${selectedLabel}`}
                    draggable={false}
                    style={{ opacity: heatmapOpacity }}
                    className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                  />
                )}
              </div>
            )}
            {!showHeatmap && (
              <span className="absolute bottom-2.5 right-3 px-2 py-0.5 rounded bg-slate-950/80 text-[10px] text-slate-400">
                Heatmap overlay hidden
              </span>
            )}
          </div>
        </div>
      ) : (
        <div
          {...bindPanZoom}
          className="relative h-[430px] bg-black flex items-center justify-center overflow-hidden select-none cursor-grab active:cursor-grabbing"
        >
          {loadingImg && !baseUrl && (
            <div className="text-xs text-slate-400">Loading radiograph...</div>
          )}
          {baseUrl && (
            <div className="relative transition-transform duration-75" style={transformStyle}>
              <img
                src={baseUrl}
                alt="Chest X-Ray"
                draggable={false}
                className="max-h-[400px] w-auto object-contain"
              />
              {showHeatmap && heatmapUrl && (
                <img
                  src={heatmapUrl}
                  alt={`Grad-CAM overlay for ${selectedLabel}`}
                  draggable={false}
                  style={{ opacity: heatmapOpacity }}
                  className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                />
              )}
            </div>
          )}
          <div className="absolute bottom-2.5 left-3 px-2.5 py-1 rounded bg-slate-950/80 text-[11px] text-slate-200 font-mono">
            {study.modality} · {study.view_position} · Drag to pan · Scroll to zoom
          </div>
        </div>
      )}

      {/* Window / Level + Heatmap Opacity Controls */}
      <div className="px-4 py-3 border-t border-slate-200/80 dark:border-slate-800/80 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <label className="flex items-center gap-2">
          <SunMedium className="h-4 w-4 text-slate-400 shrink-0" />
          <span className="w-16 text-slate-500 dark:text-slate-400">Bright {brightness}%</span>
          <input
            type="range"
            min={50}
            max={180}
            value={brightness}
            onChange={(e) => setBrightness(Number(e.target.value))}
            className="w-full accent-cyan-500"
          />
        </label>
        <label className="flex items-center gap-2">
          <Contrast className="h-4 w-4 text-slate-400 shrink-0" />
          <span className="w-16 text-slate-500 dark:text-slate-400">Contrast {contrast}%</span>
          <input
            type="range"
            min={60}
            max={200}
            value={contrast}
            onChange={(e) => setContrast(Number(e.target.value))}
            className="w-full accent-cyan-500"
          />
        </label>
        <label className="flex items-center gap-2">
          <Flame className="h-4 w-4 text-cyan-400 shrink-0" />
          <span className="w-16 text-slate-500 dark:text-slate-400">
            CAM {Math.round(heatmapOpacity * 100)}%
          </span>
          <input
            type="range"
            min={0.1}
            max={0.95}
            step={0.05}
            disabled={!showHeatmap}
            value={heatmapOpacity}
            onChange={(e) => setHeatmapOpacity(Number(e.target.value))}
            className="w-full accent-cyan-500"
          />
        </label>
      </div>
    </div>
  );
};
