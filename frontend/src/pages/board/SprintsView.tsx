import { useMemo, useState } from "react";
import type { Sprint } from "../../api/sprints";
import { Icon } from "../../components/Icon";
import { SprintDialog } from "../../components/SprintDialog";
import { SprintReportDialog } from "../../components/SprintReportDialog";
import { useBoardContext } from "../../hooks/useBoard";
import { formatHours } from "../../lib/estimate";
import { buildSprintReport } from "../../lib/sprintReport";
import {
  barHeight,
  chartLabel,
  daysLeft,
  formatDateRange,
  localToday,
  resultLabel,
  sortNewestFirst,
  sortOldestFirst,
  sprintName,
  sprintStats,
} from "../../lib/sprints";

const CHART_BARS = 6;
const CHART_HEIGHT = 150;

type DialogState = { sprint: Sprint | null } | null;

export function SprintsView() {
  const { board, columns, allTasks, sprints, isOwner, saveSprint, setSprintStatus, deleteSprint } =
    useBoardContext();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [reportId, setReportId] = useState<number | null>(null);
  const reportSprint = sprints.find((sprint) => sprint.id === reportId);

  const active = useMemo(() => sortNewestFirst(sprints.filter((s) => s.status === "ACTIVE")), [sprints]);
  const planned = useMemo(() => sortOldestFirst(sprints.filter((s) => s.status === "PLANNED")), [sprints]);
  const past = useMemo(() => sortNewestFirst(sprints.filter((s) => s.status === "COMPLETED")), [sprints]);
  const today = localToday();

  const pastRows = past.map((sprint) => ({ sprint, stats: sprintStats(sprint.id, allTasks, columns) }));
  const chartRows = [...pastRows].reverse().slice(-CHART_BARS);
  const chartMax = Math.max(0, ...chartRows.flatMap((row) => [row.stats.plannedMinutes, row.stats.spentMinutes]));

  const complete = async (sprint: Sprint) => {
    const stats = sprintStats(sprint.id, allTasks, columns);
    const left = stats.total - stats.done;
    const note = left > 0 ? ` ${left} unfinished ${left === 1 ? "task stays" : "tasks stay"} in this sprint.` : "";
    if (!window.confirm(`Complete ${sprintName(sprint)}?${note}`)) return;
    // The owner gets the report as soon as the sprint is closed.
    if (await setSprintStatus(sprint, "COMPLETED")) setReportId(sprint.id);
  };

  const hasActive = active.length > 0;

  return (
    <div className="sprints-page">
      <div className="sprints-head">
        <div>
          <div className="eyebrow">{board.name ?? `Board ${board.id}`}</div>
          <h1 className="page-title">Sprints</h1>
        </div>
        {isOwner && (
          <button className="button button-header" type="button" onClick={() => setDialog({ sprint: null })}>
            <Icon name="plus" />
            New sprint
          </button>
        )}
      </div>

      {active.map((sprint) => {
        const stats = sprintStats(sprint.id, allTasks, columns);
        const byHours = stats.plannedMinutes > 0;
        const ratio = byHours
          ? stats.doneMinutes / stats.plannedMinutes
          : stats.total > 0
            ? stats.done / stats.total
            : 0;
        const left = daysLeft(sprint.endDate, today);
        return (
          <section key={sprint.id} className="sprint-card" aria-label={`Active sprint ${sprintName(sprint)}`}>
            <div className="sprint-card-head">
              <div className="sprint-card-title">
                <div className="sprint-name-row">
                  <h2>{sprintName(sprint)}</h2>
                  <span className="sprint-badge">Active</span>
                </div>
                <div className="sprint-dates-text">{formatDateRange(sprint.startDate, sprint.endDate)}</div>
              </div>
              {isOwner && (
                <div className="sprint-card-actions">
                  <button className="button button-secondary button-header" type="button" onClick={() => setDialog({ sprint })}>
                    Edit
                  </button>
                  <button className="button button-header" type="button" onClick={() => void complete(sprint)}>
                    Complete sprint
                  </button>
                </div>
              )}
            </div>

            <div>
              <div className="sprint-progress-label">
                <span>{byHours ? "Hours done" : "Tasks done"}</span>
                <span>
                  {byHours
                    ? `${formatHours(stats.doneMinutes)} of ${formatHours(stats.plannedMinutes)}`
                    : `${stats.done} of ${stats.total}`}
                </span>
              </div>
              <div
                className="sprint-progress"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(ratio * 100)}
              >
                <div style={{ width: `${Math.round(ratio * 100)}%` }} />
              </div>
            </div>

            <div className="sprint-stats">
              <div>
                <div className="stat-label">Tasks done</div>
                <div className="stat-value">
                  {stats.done} / {stats.total}
                </div>
              </div>
              <div>
                <div className="stat-label">In progress</div>
                <div className="stat-value">{stats.inProgress}</div>
              </div>
              <div>
                <div className="stat-label">To do</div>
                <div className="stat-value">{stats.todo}</div>
              </div>
              <div>
                <div className="stat-label">Days left</div>
                <div className="stat-value">{left ?? "—"}</div>
              </div>
            </div>
          </section>
        );
      })}

      {!hasActive && (
        <section className="sprint-card sprint-empty" aria-label="No active sprint">
          <h2>No active sprint</h2>
          <p className="muted">
            {planned.length > 0
              ? isOwner
                ? "Start one of the planned sprints below."
                : "The owner has not started a sprint yet."
              : isOwner
                ? "Create a sprint to plan the work for the next weeks."
                : "The owner has not created any sprints yet."}
          </p>
        </section>
      )}

      <div className="sprints-columns">
        <div className="sprints-left">
          {planned.length > 0 && (
            <section aria-label="Planned sprints">
              <h2 className="panel-heading">Planned sprints</h2>
              <div className="member-list">
                {planned.map((sprint) => {
                  const stats = sprintStats(sprint.id, allTasks, columns);
                  return (
                    <div key={sprint.id} className="planned-row" data-sprint-id={sprint.id}>
                      <span className="planned-name">{sprintName(sprint)}</span>
                      <span className="mono planned-dates">{formatDateRange(sprint.startDate, sprint.endDate)}</span>
                      <span className="mono planned-meta">
                        {stats.total} {stats.total === 1 ? "task" : "tasks"} · {formatHours(stats.plannedMinutes)}
                      </span>
                      {isOwner && (
                        <span className="planned-actions">
                          <button className="button button-secondary button-small" type="button" onClick={() => setDialog({ sprint })}>
                            Edit
                          </button>
                          <button
                            className="button button-small"
                            type="button"
                            disabled={hasActive}
                            title={hasActive ? "Complete the active sprint first" : undefined}
                            onClick={() => void setSprintStatus(sprint, "ACTIVE")}
                          >
                            Start
                          </button>
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <section aria-label="Past sprints">
            <h2 className="panel-heading">Past sprints</h2>
            <div className="member-list sprint-table">
              <div className="sprint-row sprint-row-head">
                <span className="col-name">Sprint</span>
                <span className="col-dates">Dates</span>
                <span className="col-num">Done</span>
                <span className="col-num">Planned</span>
                <span className="col-num">Actual</span>
                <span className="col-result">Result</span>
                <span className="col-report" />
              </div>
              {pastRows.length === 0 && <p className="muted small member-empty">No completed sprints yet.</p>}
              {pastRows.map(({ sprint, stats }) => (
                <div key={sprint.id} className="sprint-row" data-sprint-id={sprint.id}>
                  <span className="col-name">
                    {isOwner ? (
                      <button className="row-title sprint-link" type="button" onClick={() => setDialog({ sprint })}>
                        {sprintName(sprint)}
                      </button>
                    ) : (
                      sprintName(sprint)
                    )}
                  </span>
                  <span className="col-dates mono">{formatDateRange(sprint.startDate, sprint.endDate)}</span>
                  <span className="col-num mono strong">
                    {stats.done} / {stats.total}
                  </span>
                  <span className="col-num mono">{formatHours(stats.plannedMinutes)}</span>
                  <span className="col-num mono accent">
                    {stats.spentMinutes > 0 ? formatHours(stats.spentMinutes) : "—"}
                  </span>
                  <span className="col-result mono">{resultLabel(stats.plannedMinutes, stats.spentMinutes)}</span>
                  <span className="col-report">
                    <button
                      className="button button-secondary button-small"
                      type="button"
                      aria-label={`Report of ${sprintName(sprint)}`}
                      onClick={() => setReportId(sprint.id)}
                    >
                      Report
                    </button>
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <section className="chart-panel" aria-label="Planned vs actual">
          <h2 className="panel-heading">Planned vs actual, hours</h2>
          {chartRows.length === 0 ? (
            <p className="muted small">The chart appears after the first sprint is completed.</p>
          ) : (
            <div className="chart-bars">
              {chartRows.map(({ sprint, stats }) => (
                <div key={sprint.id} className="chart-group">
                  <div className="chart-pair" style={{ height: CHART_HEIGHT + 35 }}>
                    <div className="chart-bar-wrap">
                      <span>{formatHours(stats.plannedMinutes).replace(" h", "")}</span>
                      <div
                        className="chart-bar planned"
                        style={{ height: barHeight(stats.plannedMinutes, chartMax, CHART_HEIGHT) }}
                      />
                    </div>
                    <div className="chart-bar-wrap">
                      <span>{stats.spentMinutes > 0 ? formatHours(stats.spentMinutes).replace(" h", "") : "—"}</span>
                      <div
                        className="chart-bar actual"
                        style={{ height: barHeight(stats.spentMinutes, chartMax, CHART_HEIGHT) }}
                      />
                    </div>
                  </div>
                  <span className="mono">{chartLabel(sprintName(sprint))}</span>
                </div>
              ))}
            </div>
          )}
          <div className="chart-legend">
            <span>
              <i className="planned" />
              Planned
            </span>
            <span>
              <i className="actual" />
              Actual
            </span>
          </div>
        </section>
      </div>

      {reportSprint && (
        <SprintReportDialog
          report={buildSprintReport(board.name ?? `Board ${board.id}`, reportSprint, allTasks, columns)}
          onClose={() => setReportId(null)}
        />
      )}

      {dialog && (
        <SprintDialog
          key={dialog.sprint?.id ?? "new"}
          sprint={dialog.sprint}
          defaultName={`Sprint ${sprints.length + 1}`}
          onSave={(input) => saveSprint(dialog.sprint, input)}
          onDelete={dialog.sprint ? () => deleteSprint(dialog.sprint as Sprint) : undefined}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
