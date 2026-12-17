import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  FileImage,
  HelpCircle,
  Loader2,
  Sparkles,
  UploadCloud,
  UserPlus,
  X,
} from "lucide-react";
import { patientsApi, studiesApi } from "../api/client";
import { CLINICAL_DISCLAIMER, type Patient, type Visit } from "../types";

const ACCEPTED_EXTS = [".dcm", ".dicom", ".png", ".jpg", ".jpeg"];

function isAcceptedFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  return ACCEPTED_EXTS.some((ext) => lower.endsWith(ext));
}

export const UploadPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialPatientId = Number(searchParams.get("patientId")) || "";

  const [patients, setPatients] = useState<Patient[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<number | "">(initialPatientId);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [visitMode, setVisitMode] = useState<"existing" | "new">("existing");
  const [selectedVisitId, setSelectedVisitId] = useState<number | "">("");

  // Quick-create patient toggle
  const [showNewPatient, setShowNewPatient] = useState(false);
  const [newPatient, setNewPatient] = useState({
    mrn: "",
    full_name: "",
    date_of_birth: "1975-06-15",
    sex: "M" as "M" | "F" | "O",
    clinical_notes: "",
  });

  // New visit inline fields
  const [newVisitReason, setNewVisitReason] = useState("Chest radiograph evaluation");
  const [newVisitHistory, setNewVisitHistory] = useState("");
  const [viewPosition, setViewPosition] = useState("PA");

  // File & drag-and-drop preview state
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Hints & progress state
  const [showHints, setShowHints] = useState(true);
  const [uploadPct, setUploadPct] = useState(0);
  const [stage, setStage] = useState<"idle" | "uploading" | "analyzing" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  const loadPatients = async (selectId?: number) => {
    const list = await patientsApi.list();
    setPatients(list);
    if (selectId) {
      setSelectedPatientId(selectId);
    } else if (!selectedPatientId && list.length > 0) {
      setSelectedPatientId(list[0].id);
    }
  };

  useEffect(() => {
    loadPatients(typeof initialPatientId === "number" ? initialPatientId : undefined);
  }, []);

  useEffect(() => {
    if (!selectedPatientId) {
      setVisits([]);
      setSelectedVisitId("");
      return;
    }
    patientsApi.get(Number(selectedPatientId)).then((detail) => {
      setVisits(detail.visits);
      if (detail.visits.length > 0) {
        setSelectedVisitId(detail.visits[0].id);
        setVisitMode("existing");
      } else {
        setSelectedVisitId("");
        setVisitMode("new");
      }
    });
  }, [selectedPatientId]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleSelectFile = (incoming: File | null) => {
    setError(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    if (!incoming) {
      setFile(null);
      return;
    }
    if (!isAcceptedFile(incoming)) {
      setError("Unsupported file format. Please upload a DICOM (.dcm), PNG, or JPG chest X-ray.");
      return;
    }
    setFile(incoming);
    const lower = incoming.name.toLowerCase();
    if (!lower.endsWith(".dcm") && !lower.endsWith(".dicom")) {
      setPreviewUrl(URL.createObjectURL(incoming));
    }
  };

  const handleCreateQuickPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const created = await patientsApi.create(newPatient);
      setShowNewPatient(false);
      setNewPatient({
        mrn: "",
        full_name: "",
        date_of_birth: "1975-06-15",
        sex: "M",
        clinical_notes: "",
      });
      await loadPatients(created.id);
    } catch (err: any) {
      setError(err?.response?.data?.detail || "Failed to register patient.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatientId || !file) return;
    setError(null);
    setStage("uploading");
    setUploadPct(0);

    try {
      let targetVisitId = selectedVisitId;
      if (visitMode === "new" || !targetVisitId) {
        const createdVisit = await patientsApi.createVisit(Number(selectedPatientId), {
          reason_for_visit: newVisitReason.trim() || "Chest radiograph evaluation",
          clinical_history: newVisitHistory.trim() || undefined,
        });
        targetVisitId = createdVisit.id;
      }

      const study = await studiesApi.upload(
        Number(selectedPatientId),
        Number(targetVisitId),
        viewPosition,
        file,
        (pct) => {
          setUploadPct(pct);
          if (pct >= 100) setStage("analyzing");
        }
      );
      setStage("done");
      setTimeout(() => navigate(`/studies/${study.id}`), 350);
    } catch (err: any) {
      setStage("idle");
      setError(err?.response?.data?.detail || "Upload and AI inference failed.");
    }
  };

  const busy = stage === "uploading" || stage === "analyzing";
  const isDicom =
    file && (file.name.toLowerCase().endsWith(".dcm") || file.name.toLowerCase().endsWith(".dicom"));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-500 dark:text-cyan-400 flex items-center justify-center">
              <UploadCloud className="h-5 w-5" />
            </span>
            Guided Chest X-Ray Upload &amp; AI Analysis
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Drop a DICOM, PNG, or JPG radiograph to run CLAHE enhancement, DenseNet121 screening, and Grad-CAM localization.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowHints((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 hover:border-cyan-500/50 transition"
        >
          <HelpCircle className="h-3.5 w-3.5 text-cyan-500" />
          {showHints ? "Hide Step Guide" : "Show Step Guide"}
        </button>
      </div>

      {showHints && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            {
              step: "Step 1 · Patient",
              desc: "Pick an existing patient or click + Register Patient inline without leaving this screen.",
              done: Boolean(selectedPatientId),
            },
            {
              step: "Step 2 · Clinical Visit",
              desc: "Attach to an existing encounter or auto-create a new visit with clinical history.",
              done: visitMode === "new" ? Boolean(newVisitReason.trim()) : Boolean(selectedVisitId),
            },
            {
              step: "Step 3 · Radiograph & AI",
              desc: "Drag & drop your DICOM/PNG/JPG chest X-ray, preview it, and launch DenseNet121 + Grad-CAM.",
              done: Boolean(file),
            },
          ].map((item) => (
            <div
              key={item.step}
              className={`pacs-panel p-3.5 flex items-start gap-3 ${
                item.done ? "border-cyan-500/40" : ""
              }`}
            >
              <CheckCircle2
                className={`h-4 w-4 mt-0.5 shrink-0 ${
                  item.done ? "text-cyan-500" : "text-slate-400"
                }`}
              />
              <div>
                <div className="text-xs font-semibold text-cyan-600 dark:text-cyan-400">
                  {item.step}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-4 py-3 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Patient & Visit Selection */}
        <div className="lg:col-span-5 space-y-5">
          <div className="pacs-panel p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">1. Patient Selection</h2>
              <button
                type="button"
                onClick={() => setShowNewPatient((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {showNewPatient ? "Cancel" : "+ Register Patient"}
              </button>
            </div>

            {!showNewPatient ? (
              <select
                value={selectedPatientId}
                onChange={(e) => setSelectedPatientId(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-sm"
              >
                <option value="">Select patient...</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.patient_code} — {p.full_name} ({p.mrn})
                  </option>
                ))}
              </select>
            ) : (
              <form onSubmit={handleCreateQuickPatient} className="space-y-3 pt-1">
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    required
                    placeholder="MRN (e.g. MRN-9021)"
                    value={newPatient.mrn}
                    onChange={(e) => setNewPatient({ ...newPatient, mrn: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-xs"
                  />
                  <select
                    value={newPatient.sex}
                    onChange={(e) =>
                      setNewPatient({ ...newPatient, sex: e.target.value as "M" | "F" | "O" })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-xs"
                  >
                    <option value="M">Male</option>
                    <option value="F">Female</option>
                    <option value="O">Other</option>
                  </select>
                </div>
                <input
                  required
                  placeholder="Patient Full Name"
                  value={newPatient.full_name}
                  onChange={(e) => setNewPatient({ ...newPatient, full_name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-xs"
                />
                <input
                  type="date"
                  required
                  value={newPatient.date_of_birth}
                  onChange={(e) => setNewPatient({ ...newPatient, date_of_birth: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-xs"
                />
                <button
                  type="submit"
                  className="w-full py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition"
                >
                  Save &amp; Select Patient
                </button>
              </form>
            )}
          </div>

          <div className="pacs-panel p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">2. Clinical Visit &amp; Projection</h2>
              {visits.length > 0 && (
                <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px] font-medium">
                  <button
                    type="button"
                    onClick={() => setVisitMode("existing")}
                    className={`px-2 py-1 rounded-md transition ${
                      visitMode === "existing"
                        ? "bg-cyan-600 text-white"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    Existing
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisitMode("new")}
                    className={`px-2 py-1 rounded-md transition ${
                      visitMode === "new"
                        ? "bg-cyan-600 text-white"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    + New Visit
                  </button>
                </div>
              )}
            </div>

            {visitMode === "existing" && visits.length > 0 ? (
              <select
                value={selectedVisitId}
                onChange={(e) => setSelectedVisitId(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-sm"
              >
                {visits.map((v) => (
                  <option key={v.id} value={v.id}>
                    {new Date(v.visit_date).toLocaleDateString()} — {v.reason_for_visit}
                  </option>
                ))}
              </select>
            ) : (
              <div className="space-y-2.5">
                <input
                  required
                  value={newVisitReason}
                  onChange={(e) => setNewVisitReason(e.target.value)}
                  placeholder="Reason for visit (e.g., Persistent cough / fever)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-sm"
                />
                <textarea
                  rows={2}
                  value={newVisitHistory}
                  onChange={(e) => setNewVisitHistory(e.target.value)}
                  placeholder="Optional clinical history / vitals (e.g., SpO2 94%)..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Radiographic View Position
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  ["PA", "PA (Standard)"],
                  ["AP", "AP (Portable)"],
                  ["LATERAL", "Lateral"],
                ].map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setViewPosition(val)}
                    className={`py-2 px-2.5 rounded-xl text-xs font-medium border transition ${
                      viewPosition === val
                        ? "border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300"
                        : "border-slate-200 dark:border-slate-700 hover:border-slate-400"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Drag-and-Drop Upload + Preview + Progress */}
        <form onSubmit={handleSubmit} className="lg:col-span-7 pacs-panel p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">3. Drag &amp; Drop Chest X-Ray</h2>
            <span className="text-[11px] font-mono text-slate-500">
              DICOM (.dcm) · PNG · JPG · Max 25 MB
            </span>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleSelectFile(e.dataTransfer.files?.[0] || null);
            }}
            onClick={() => !file && fileInputRef.current?.click()}
            className={`relative rounded-2xl border-2 border-dashed p-6 transition cursor-pointer flex flex-col items-center justify-center min-h-[290px] ${
              dragging
                ? "border-cyan-400 bg-cyan-500/10"
                : file
                ? "border-cyan-500/40 bg-slate-950/80 cursor-default"
                : "border-slate-300 dark:border-slate-700 hover:border-cyan-500/60 bg-slate-50/70 dark:bg-slate-950/50"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".dcm,.dicom,.png,.jpg,.jpeg"
              onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
              className="hidden"
            />

            {!file ? (
              <div className="text-center space-y-3">
                <div className="mx-auto h-14 w-14 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-500 flex items-center justify-center">
                  <UploadCloud className="h-7 w-7" />
                </div>
                <div>
                  <p className="text-sm font-semibold">
                    Drop your chest radiograph here, or{" "}
                    <span className="text-cyan-500 underline">browse files</span>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    DICOM identifiers are stripped automatically; images are enhanced with CLAHE before inference.
                  </p>
                </div>
              </div>
            ) : (
              <div className="w-full flex flex-col sm:flex-row items-center gap-5">
                <div className="w-48 h-48 rounded-xl bg-black border border-slate-800 overflow-hidden flex items-center justify-center shrink-0">
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt="Selected Chest X-Ray Preview"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <div className="text-center p-4 text-slate-300 space-y-1.5">
                      <FileImage className="h-10 w-10 mx-auto text-cyan-400" />
                      <div className="text-xs font-mono">DICOM STUDY</div>
                      <div className="text-[10px] text-slate-500">Server-side pixel decode</div>
                    </div>
                  )}
                </div>

                <div className="flex-1 space-y-2 text-left w-full">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-white break-all">{file.name}</div>
                      <div className="text-xs text-slate-400 font-mono mt-0.5">
                        {(file.size / 1024).toFixed(1)} KB · {isDicom ? "DICOM" : file.type || "IMAGE"}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelectFile(null);
                      }}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 transition"
                      title="Remove file"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 text-xs text-slate-300 space-y-1">
                    <div className="font-medium text-cyan-400">Ready for AI Pipeline</div>
                    <div>• Resize to 224×224 &amp; CLAHE contrast equalization</div>
                    <div>• DenseNet121 multi-label classification (9 findings)</div>
                    <div>• Grad-CAM spatial attention overlay generation</div>
                  </div>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs text-cyan-400 hover:underline"
                  >
                    Choose a different file
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Progress Bar */}
          {stage !== "idle" && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-cyan-500 flex items-center gap-1.5">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {stage === "uploading"
                    ? `Uploading radiograph (${uploadPct}%)...`
                    : stage === "analyzing"
                    ? "Running CLAHE, DenseNet121 & Grad-CAM..."
                    : "Analysis complete! Opening PACS viewer..."}
                </span>
                <span className="font-mono text-slate-400">
                  {stage === "uploading" ? `${uploadPct}%` : "100%"}
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-500 to-sky-500 transition-all duration-300"
                  style={{ width: `${stage === "uploading" ? Math.max(10, uploadPct) : 100}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {CLINICAL_DISCLAIMER}
            </span>
            <button
              type="submit"
              disabled={busy || !selectedPatientId || !file}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-sky-600 hover:from-cyan-500 hover:to-sky-500 text-white text-sm font-semibold shadow-glow disabled:opacity-50 transition"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {busy ? "Analyzing..." : "Upload & Run AI Analysis"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
