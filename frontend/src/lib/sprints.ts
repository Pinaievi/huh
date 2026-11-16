import type { Sprint } from "../api/sprints";
import type { Column, Task } from "../api/tasks";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const sprintName = (sprint: Sprint): string => sprint.name ?? `Sprint ${sprint.id}`;

export const toDateInput = (iso: string | null): string => (iso ? iso.slice(0, 10) : "");

export const fromDateInput = (value: string): string | null =>
  value === "" ? null : `${value}T00:00:00.000Z`;

const parseDay = (value: string): [number, number, number] => {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return [year ?? 0, month ?? 1, day ?? 1];
};

const shortDate = (iso: string): string => {
  const [, month, day] = parseDay(iso);
  return `${MONTHS[month - 1] ?? ""} ${day}`;
};

export function formatDateRange(start: string | null, end: string | null): string {
  if (start && end) return `${shortDate(start)} – ${shortDate(end)}`;
  if (start) return `From ${shortDate(start)}`;
  if (end) return `Until ${shortDate(end)}`;
  return "No dates";
}

export function daysLeft(end: string | null, today: string): number | null {
  if (!end) return null;
  const toDay = (value: string) => {
    const [year, month, day] = parseDay(value);
    return Date.UTC(year, month - 1, day) / 86_400_000;
  };
  return Math.max(0, toDay(end) - toDay(today));
}

export const localToday = (now: Date = new Date()): string => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

export interface SprintStats {
  total: number;
  done: number;
  inProgress: number;
  todo: number;
  plannedMinutes: number;
  doneMinutes: number;
  spentMinutes: number;
}

export function sprintStats(sprintId: number, tasks: Task[], columns: Column[]): SprintStats {
  const kinds = new Map(columns.map((column) => [column.id, column.kind]));
  const stats: SprintStats = {
    total: 0,
    done: 0,
    inProgress: 0,
    todo: 0,
    plannedMinutes: 0,
    doneMinutes: 0,
    spentMinutes: 0,
  };
  for (const task of tasks) {
    if (task.sprintId !== sprintId) continue;
    const kind = kinds.get(task.columnId);
    const minutes = task.estimateMinutes ?? 0;
    stats.total += 1;
    stats.plannedMinutes += minutes;
    stats.spentMinutes += task.spentMinutes ?? 0;
    if (kind === "DONE") {
      stats.done += 1;
      stats.doneMinutes += minutes;
    } else if (kind === "IN_PROGRESS") {
      stats.inProgress += 1;
    } else {
      stats.todo += 1;
    }
  }
  return stats;
}

const startKey = (sprint: Sprint) => sprint.startDate ?? "";

export const sortNewestFirst = (sprints: Sprint[]): Sprint[] =>
  [...sprints].sort((a, b) => startKey(b).localeCompare(startKey(a)) || b.id - a.id);

export const sortOldestFirst = (sprints: Sprint[]): Sprint[] =>
  [...sprints].sort((a, b) => {
    if (!a.startDate !== !b.startDate) return a.startDate ? -1 : 1;
    return startKey(a).localeCompare(startKey(b)) || a.id - b.id;
  });

export function resultLabel(plannedMinutes: number, spentMinutes: number): string {
  if (spentMinutes === 0) return "—";
  const diff = Math.round(((spentMinutes - plannedMinutes) / 60) * 10) / 10;
  return `${diff > 0 ? "+" : ""}${diff} h`;
}

export function chartLabel(name: string): string {
  const number = /(\d+)\s*$/.exec(name);
  if (number) return `S${number[1]}`;
  return name.length > 6 ? `${name.slice(0, 5)}…` : name;
}

export function barHeight(value: number, max: number, full: number): number {
  if (value <= 0 || max <= 0) return 0;
  return Math.max(2, Math.round((value / max) * full));
}

/** Sprints in the order a picker should list them: active first, then planned, then completed. */
export const pickerOrder = (sprints: Sprint[]): Sprint[] => [
  ...sortNewestFirst(sprints.filter((s) => s.status === "ACTIVE")),
  ...sortOldestFirst(sprints.filter((s) => s.status === "PLANNED")),
  ...sortNewestFirst(sprints.filter((s) => s.status === "COMPLETED")),
];

/** Name plus a hint for sprints that are running or already over. */
export const sprintOptionLabel = (sprint: Sprint): string => {
  const name = sprintName(sprint);
  if (sprint.status === "ACTIVE") return `${name} · active`;
  if (sprint.status === "COMPLETED") return `${name} · completed`;
  return name;
};
