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

export const formatDay = (value: string): string => shortDate(value);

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

export const SPRINT_WEEKS = [1, 2, 3, 4] as const;

export const weeksLabel = (weeks: number): string => (weeks === 1 ? "1 week" : `${weeks} weeks`);

const dayNumber = (value: string): number => {
  const [year, month, day] = parseDay(value);
  return Date.UTC(year, month - 1, day) / 86_400_000;
};

/** `day` (YYYY-MM-DD) moved by `days`, in the same format. */
export function addDays(day: string, days: number): string {
  const date = new Date((dayNumber(day) + days) * 86_400_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** The end date of a sprint that lasts `weeks` full weeks from `start`. */
export const endForWeeks = (start: string, weeks: number): string => addDays(start, weeks * 7);

/** The preset length (in weeks) that matches these dates exactly, if there is one. */
export function sprintWeeks(start: string | null, end: string | null): number | null {
  if (!start || !end) return null;
  const days = dayNumber(end) - dayNumber(start);
  return SPRINT_WEEKS.find((weeks) => weeks * 7 === days) ?? null;
}

export const activeSprint = (sprints: Sprint[]): Sprint | undefined =>
  sortNewestFirst(sprints.filter((s) => s.status === "ACTIVE"))[0];

export interface Deadline {
  sprint: Sprint;
  /** The sprint's end date as YYYY-MM-DD. */
  date: string;
  /** Whole days from today; negative once the date has passed. */
  days: number;
}

/**
 * The closest sprint end date that is still ahead. When every open sprint is already
 * past its end date, the oldest overdue one is returned so the board does not look calm.
 */
export function nearestDeadline(sprints: Sprint[], today: string): Deadline | null {
  const open = sprints
    .filter((s) => s.status !== "COMPLETED" && s.endDate !== null)
    .map((sprint) => ({ sprint, date: (sprint.endDate as string).slice(0, 10) }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.sprint.id - b.sprint.id);
  const chosen = open.find((item) => item.date >= today.slice(0, 10)) ?? open[0];
  if (!chosen) return null;
  return { ...chosen, days: dayNumber(chosen.date) - dayNumber(today) };
}

/** "in 3 days", "today", "2 days overdue". */
export function deadlineLabel(deadline: Deadline): string {
  const days = Math.abs(deadline.days);
  const unit = days === 1 ? "day" : "days";
  if (deadline.days === 0) return "today";
  return deadline.days > 0 ? `in ${days} ${unit}` : `${days} ${unit} overdue`;
}

export interface SprintEndNotice {
  tone: "soon" | "today" | "overdue";
  message: string;
}

/**
 * What to say about the running sprint's end date: it ends tomorrow, today, or is past it.
 * Returns null while there is more than a day left, and for sprints that are not running.
 */
export function sprintEndNotice(sprint: Sprint, today: string, unfinished: number): SprintEndNotice | null {
  if (sprint.status !== "ACTIVE" || !sprint.endDate) return null;
  const days = dayNumber(sprint.endDate) - dayNumber(today);
  if (days > 1) return null;

  const name = sprintName(sprint);
  const rest =
    unfinished === 0
      ? "All its tasks are done."
      : `${unfinished} ${unfinished === 1 ? "task is" : "tasks are"} not done.`;
  if (days === 1) return { tone: "soon", message: `${name} ends tomorrow. ${rest}` };
  if (days === 0) return { tone: "today", message: `${name} ends today. ${rest}` };
  const ago = days === -1 ? "yesterday" : `${-days} days ago`;
  return { tone: "overdue", message: `${name} ended ${ago} and is still running. ${rest}` };
}

/** "3 days left", "ends today", "2 days overdue" for the end date of the running sprint. */
export function timeLeftLabel(end: string | null, today: string): string | null {
  if (!end) return null;
  const days = dayNumber(end) - dayNumber(today);
  if (days === 0) return "ends today";
  const count = Math.abs(days);
  const unit = count === 1 ? "day" : "days";
  return days > 0 ? `${count} ${unit} left` : `${count} ${unit} overdue`;
}

export interface SprintFolder {
  key: string;
  /** `null` is the folder of tasks that are not in any sprint. */
  sprint: Sprint | null;
  tasks: Task[];
}

/** One folder per sprint (active, planned, completed) and a last one for tasks without a sprint. */
export function sprintFolders(tasks: Task[], sprints: Sprint[]): SprintFolder[] {
  const known = new Set(sprints.map((sprint) => sprint.id));
  const folders: SprintFolder[] = pickerOrder(sprints).map((sprint) => ({
    key: `sprint-${sprint.id}`,
    sprint,
    tasks: tasks.filter((task) => task.sprintId === sprint.id),
  }));
  folders.push({
    key: "no-sprint",
    sprint: null,
    tasks: tasks.filter((task) => task.sprintId === null || !known.has(task.sprintId)),
  });
  return folders;
}

/** How many tasks sit in no sprint folder at all. Tasks of other sprints, finished ones too, do not count. */
export function tasksWithoutSprint(tasks: Task[], sprints: Sprint[]): number {
  return sprintFolders(tasks, sprints).find((folder) => folder.sprint === null)?.tasks.length ?? 0;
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
