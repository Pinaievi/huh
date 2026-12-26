import type { Sprint } from "../api/sprints";
import type { Column, Task } from "../api/tasks";
import { formatDateRange, sprintName, sprintStats } from "./sprints";
import { xlsxFile } from "./xlsx";
import type { XlsxCell } from "./xlsx";

export interface ReportTask {
  id: number;
  title: string;
  status: string;
  description: string;
  assignees: string;
  assigneeEmails: string;
  estimateMinutes: number | null;
  spentMinutes: number;
  createdAt: string | null;
  completedAt: string | null;
}

export interface SprintReport {
  boardName: string;
  sprintName: string;
  dates: string;
  total: number;
  plannedMinutes: number;
  doneMinutes: number;
  /** Tasks of the sprint nobody has estimated, so the hour figures do not include them. */
  unestimated: number;
  done: ReportTask[];
  notDone: ReportTask[];
}

/** What the sprint achieved, counted from the tasks as they are right now. */
export function buildSprintReport(boardName: string, sprint: Sprint, tasks: Task[], columns: Column[]): SprintReport {
  const columnById = new Map(columns.map((column) => [column.id, column]));
  const inSprint = tasks
    .filter((task) => task.sprintId === sprint.id)
    .sort(
      (a, b) =>
        (columnById.get(a.columnId)?.position ?? 0) - (columnById.get(b.columnId)?.position ?? 0) ||
        a.position - b.position,
    );
  const row = (task: Task): ReportTask => ({
    id: task.id,
    title: task.title ?? `Task ${task.id}`,
    status: columnById.get(task.columnId)?.name ?? `Column ${task.columnId}`,
    description: task.description ?? "",
    assignees: task.assignees.map((a) => a.user.username ?? a.user.email).join(", "),
    assigneeEmails: task.assignees.map((a) => a.user.email).join(", "),
    estimateMinutes: task.estimateMinutes,
    spentMinutes: task.spentMinutes ?? 0,
    createdAt: task.createdAt ?? null,
    completedAt: task.completedAt ?? null,
  });
  const isDone = (task: Task) => columnById.get(task.columnId)?.kind === "DONE";
  const stats = sprintStats(sprint.id, tasks, columns);

  return {
    boardName,
    sprintName: sprintName(sprint),
    dates: formatDateRange(sprint.startDate, sprint.endDate),
    total: stats.total,
    plannedMinutes: stats.plannedMinutes,
    doneMinutes: stats.doneMinutes,
    unestimated: inSprint.filter((task) => task.estimateMinutes === null).length,
    done: inSprint.filter(isDone).map(row),
    notDone: inSprint.filter((task) => !isDone(task)).map(row),
  };
}

const hours = (minutes: number): number => Math.round((minutes / 60) * 10) / 10;

/** "2026-11-29 14:05" in the reader's own time zone, which spreadsheets read as a date. */
function dateTime(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Calendar time between creating and finishing a task. This is not the time worked on it. */
function daysToComplete(task: ReportTask): number | null {
  if (!task.createdAt || !task.completedAt) return null;
  const days = (Date.parse(task.completedAt) - Date.parse(task.createdAt)) / 86_400_000;
  return Number.isFinite(days) && days >= 0 ? Math.round(days * 10) / 10 : null;
}

/**
 * A CSV cell. Text that starts like a formula gets a leading apostrophe, so a task title
 * such as `=1+1` is shown as text by spreadsheet programs instead of being run.
 */
function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Where the task table starts: the row with the column names. */
const TABLE_HEADER_ROW = 9;

/** The report as rows of cells, shared by the CSV and the Excel file. Numbers stay numbers. */
export function reportRows(report: SprintReport): XlsxCell[][] {
  const rows: XlsxCell[][] = [
    ["Board", report.boardName],
    ["Sprint", report.sprintName],
    ["Dates", report.dates],
    ["Tasks done", report.done.length],
    ["Tasks not done", report.notDone.length],
    ["Planned hours", hours(report.plannedMinutes)],
    ["Done hours", hours(report.doneMinutes)],
    ["Tasks without estimate", report.unestimated],
    [],
    [
      "Result",
      "Task ID",
      "Task",
      "Description",
      "Status",
      "Assignees",
      "Assignee emails",
      "Estimate hours",
      "Spent hours",
      "Created",
      "Completed",
      "Days from creation to completion",
    ],
  ];
  const add = (result: string, task: ReportTask) =>
    rows.push([
      result,
      task.id,
      task.title,
      task.description,
      task.status,
      task.assignees,
      task.assigneeEmails,
      task.estimateMinutes === null ? null : hours(task.estimateMinutes),
      // Empty rather than 0 while nothing records time spent: 0 would claim no work was done.
      task.spentMinutes > 0 ? hours(task.spentMinutes) : null,
      dateTime(task.createdAt),
      dateTime(task.completedAt),
      daysToComplete(task),
    ]);
  for (const task of report.done) add("Done", task);
  for (const task of report.notDone) add("Not done", task);
  return rows;
}

export function reportCsv(report: SprintReport): string {
  return (
    reportRows(report)
      .map((row) => row.map((value) => cell(value === null ? "" : String(value))).join(","))
      .join("\r\n") + "\r\n"
  );
}

/**
 * The report as an Excel file. A CSV opened by double click in Excel is split by the computer's list
 * separator, which is ";" on Russian or Ukrainian Windows, so every line lands in one cell; this does not.
 */
export function reportXlsx(report: SprintReport): Uint8Array<ArrayBuffer> {
  return xlsxFile(reportRows(report), {
    sheetName: report.sprintName,
    widths: [22, 9, 36, 40, 16, 22, 28, 10, 10, 17, 17, 14],
    boldRows: [TABLE_HEADER_ROW],
    boldColumns: [],
  });
}

/** A file name without characters that Windows or macOS refuse. */
export function reportFileName(report: SprintReport, extension: "csv" | "xlsx" = "csv"): string {
  const base = `${report.boardName} - ${report.sprintName}`
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return `${base || "sprint"} report.${extension}`;
}
