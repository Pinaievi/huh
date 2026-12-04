import { useEffect, useRef } from "react";
import { formatHours } from "../lib/estimate";
import { reportCsv, reportFileName, reportXlsx } from "../lib/sprintReport";
import type { ReportTask, SprintReport } from "../lib/sprintReport";
import { Icon } from "./Icon";

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function download(report: SprintReport, format: "csv" | "xlsx") {
  const blob =
    format === "xlsx"
      ? new Blob([reportXlsx(report)], { type: XLSX_TYPE })
      : // The byte order mark makes spreadsheets read the file as UTF-8, so non-Latin titles stay readable.
        new Blob(["﻿", reportCsv(report)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = reportFileName(report, format);
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function TaskList({ heading, tasks, empty }: { heading: string; tasks: ReportTask[]; empty: string }) {
  return (
    <section className="report-section" aria-label={heading}>
      <h3>
        {heading} <span className="mono">{tasks.length}</span>
      </h3>
      {tasks.length === 0 ? (
        <p className="muted small">{empty}</p>
      ) : (
        <ul className="report-list">
          {tasks.map((task) => (
            <li key={task.id}>
              <span className="report-title">{task.title}</span>
              <span className="report-meta muted">
                {task.status}
                {task.assignees && ` · ${task.assignees}`}
              </span>
              <span className="report-estimate mono">
                {task.estimateMinutes === null ? "—" : formatHours(task.estimateMinutes)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function SprintReportDialog({ report, onClose }: { report: SprintReport; onClose(): void }) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="overlay" onMouseDown={onClose}>
      <div
        className="dialog report-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={`Report of ${report.sprintName}`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="report-head">
          <div>
            <div className="eyebrow">Sprint report · {report.boardName}</div>
            <h2>{report.sprintName}</h2>
            <div className="mono muted">{report.dates}</div>
          </div>
          <button ref={closeRef} className="icon-button" type="button" aria-label="Close report" onClick={onClose}>
            <Icon name="x" />
          </button>
        </div>

        <dl className="report-stats">
          <div>
            <dt>Tasks done</dt>
            <dd>
              {report.done.length} / {report.total}
            </dd>
          </div>
          <div>
            <dt>Not done</dt>
            <dd>{report.notDone.length}</dd>
          </div>
          <div>
            <dt>Planned</dt>
            <dd>{formatHours(report.plannedMinutes)}</dd>
          </div>
          <div>
            <dt>Hours done</dt>
            <dd>{formatHours(report.doneMinutes)}</dd>
          </div>
        </dl>

        {report.unestimated > 0 && (
          <p className="muted small">
            {report.unestimated} {report.unestimated === 1 ? "task has" : "tasks have"} no estimate, so the hours do not
            include {report.unestimated === 1 ? "it" : "them"}.
          </p>
        )}

        <TaskList heading="Done" tasks={report.done} empty="No task was finished." />
        <TaskList heading="Not done" tasks={report.notDone} empty="Everything was finished." />

        <p className="muted small">
          Counted from the tasks as they are now. The report is not saved on the server: download it to keep this version.
        </p>
        <div className="dialog-actions">
          <button className="button button-secondary" type="button" onClick={onClose}>
            Close
          </button>
          <button className="button button-secondary" type="button" onClick={() => download(report, "csv")}>
            CSV
          </button>
          <button className="button" type="button" onClick={() => download(report, "xlsx")}>
            Download Excel
          </button>
        </div>
      </div>
    </div>
  );
}
