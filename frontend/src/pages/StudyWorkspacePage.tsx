import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, TrendingUp } from "lucide-react";
import { patientsApi, studiesApi } from "../api/client";
import { FindingsPanel } from "../components/FindingsPanel";
import { ReportEditor } from "../components/ReportEditor";
import { XrayViewer } from "../components/XrayViewer";
import type { PatientDetail, ProgressionResponse, Study } from "../types";

export const StudyWorkspacePage: React.FC = () => {
  const { id } = useParams();
  const studyId = Number(id);

  const [study, setStudy] = useState<Study | null>(null);
  const [patient, setPatient] = useState<PatientDetail | null>(null);
  const [progression, setProgression] = useState<ProgressionResponse | null>(null);
  const [selectedLabel, setSelectedLabel] = useState<string>("No Finding");

  useEffect(() => {
    studiesApi.get(studyId).then((s) => {
      setStudy(s);
      setSelectedLabel(s.primary_finding);
      patientsApi.get(s.patient_id).then(setPatient);
      patientsApi.getProgression(s.patient_id, s.id).then(setProgression);
    });
  }, [studyId]);

  if (!study || !patient) {
    return <div className="text-sm text-slate-500">Loading study workspace...</div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to={`/patients/${patient.id}`}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-xl font-bold">
              Study #{study.id} · {patient.full_name}{" "}
              <span className="text-sm font-mono text-teal-500">({patient.patient_code})</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {study.modality} · {study.view_position} · Uploaded{" "}
              {new Date(study.created_at).toLocaleString()}
            </p>
          </div>
        </div>

        <Link
          to={`/patients/${patient.id}`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:border-teal-500"
        >
          <TrendingUp className="h-3.5 w-3.5 text-teal-500" />
          Full Progression Timeline
        </Link>
      </div>

      {progression && progression.timeline.length >= 2 && (
        <div className="rounded-xl border border-teal-200 dark:border-teal-900/60 bg-teal-50/70 dark:bg-teal-950/30 px-4 py-3 text-xs text-slate-800 dark:text-slate-200">
          <span className="font-semibold text-teal-700 dark:text-teal-300 uppercase mr-2">
            Prior Comparison:
          </span>
          {progression.summary}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 space-y-5">
          <XrayViewer
            study={study}
            selectedLabel={selectedLabel}
            onSelectLabel={setSelectedLabel}
          />
          <FindingsPanel
            study={study}
            selectedLabel={selectedLabel}
            onSelectLabel={setSelectedLabel}
          />
        </div>

        <div className="xl:col-span-5">
          <ReportEditor studyId={study.id} patientCode={patient.patient_code} />
        </div>
      </div>
    </div>
  );
};
