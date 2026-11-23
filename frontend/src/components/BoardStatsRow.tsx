import { useBoardStats } from "../hooks/useBoardStats";
import { deadlineLabel, formatDay } from "../lib/sprints";

function Stat({ label, value, hint, title }: { label: string; value: string; hint?: string; title?: string }) {
  return (
    <div className="board-stat" title={title ?? value}>
      <div className="stat-label">{label}</div>
      <div className="board-stat-value">{value}</div>
      {hint && <div className="board-stat-hint mono">{hint}</div>}
    </div>
  );
}

export function BoardStatsRow({ boardId, name }: { boardId: number; name: string }) {
  const { stats } = useBoardStats(boardId);
  const wait = "…";
  const number = (value: number | null | undefined) => (value === undefined ? wait : value === null ? "—" : String(value));

  const commits = stats === null ? wait : stats.commits === null ? "—" : `${stats.commits.count}${stats.commits.capped ? "+" : ""}`;
  const sprint = stats === null || stats.activeSprint === undefined ? wait : (stats.activeSprint ?? "None");
  const deadline = stats?.deadline;

  return (
    <div className="board-stats" role="group" aria-label={`Statistics of ${name}`}>
      <Stat label="Commits" value={commits} />
      <Stat label="Tasks" value={number(stats?.tasks)} />
      <Stat label="Active sprint" value={sprint} />
      <Stat label="Members" value={number(stats?.members)} />
      <Stat
        label="Next deadline"
        value={stats === null || deadline === undefined ? wait : deadline ? formatDay(deadline.date) : "—"}
        hint={deadline ? deadlineLabel(deadline) : undefined}
        title={deadline ? `${deadline.sprint.name ?? `Sprint ${deadline.sprint.id}`} ends ${formatDay(deadline.date)}` : undefined}
      />
    </div>
  );
}
