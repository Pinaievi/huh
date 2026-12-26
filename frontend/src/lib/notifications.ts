import type { AppNotification } from "../api/notifications";
import { formatWhen } from "./git";

/** What a notification is about; the page picks an icon and tone from it. */
export type NotificationKind = "assigned" | "task" | "comment" | "deadline" | "overdue" | "sprint" | "other";

export interface NotificationText {
  title: string;
  text: string;
  kind: NotificationKind;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const FIELD_LABELS: Record<string, string> = {
  title: "title",
  description: "description",
  columnId: "status",
  position: "position",
  sprintId: "sprint",
  estimateMinutes: "estimate",
  spentMinutes: "time spent",
  parentTaskId: "parent task",
  userId: "assignee",
  deadline: "deadline",
};

const payloadOf = (notification: AppNotification): Record<string, unknown> =>
  isRecord(notification.payload) ? notification.payload : {};

const positiveInt = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null;

export const unreadCount = (items: AppNotification[]): number =>
  items.reduce((count, item) => (item.readAt === null ? count + 1 : count), 0);

/** True when the person who made the change is the one being told about it. */
export function isOwnAction(notification: AppNotification, userId: number | null): boolean {
  if (userId === null) return false;
  return payloadOf(notification).changed_by === userId;
}

/** The task a payload is about, e.g. "Fix login" or "Task 7". */
function taskLabel(payload: Record<string, unknown>): string {
  const title = typeof payload.task_title === "string" ? payload.task_title.trim() : "";
  if (title) return title;
  const ref = typeof payload.task_ref === "string" ? payload.task_ref.trim() : "";
  if (ref) return ref;
  const id = positiveInt(payload.task_id);
  return id !== null ? `Task ${id}` : "A task";
}

/** " · Board name" when the payload says which board it is, otherwise nothing. */
function boardSuffix(payload: Record<string, unknown>): string {
  const name = typeof payload.board_name === "string" ? payload.board_name.trim() : "";
  return name ? ` · ${name}` : "";
}

function describeTaskChange(payload: Record<string, unknown>, userId: number | null): NotificationText {
  const task = taskLabel(payload);
  const changes = isRecord(payload.changes) ? payload.changes : {};
  const assignee = changes.userId;

  if (Array.isArray(assignee) && userId !== null) {
    const [from, to] = assignee;
    if (to === userId) {
      return { title: "You were assigned to a task", text: `${task}${boardSuffix(payload)}`, kind: "assigned" };
    }
    if (from === userId && to === null) {
      return { title: "You were removed from a task", text: `${task}${boardSuffix(payload)}`, kind: "assigned" };
    }
  }

  // A new task is reported as a change from nothing, and every task starts in a column.
  const column = changes.columnId;
  if (Array.isArray(column) && column[0] === null && column[1] !== null) {
    return { title: "A task was created", text: `${task}${boardSuffix(payload)}`, kind: "task" };
  }

  // `completedAt` only follows the move into or out of Done, which "status" already says.
  const fields = Object.keys(changes)
    .filter((key) => key !== "completedAt")
    .map((key) => FIELD_LABELS[key] ?? key);
  const changed = fields.length > 0 ? ` · changed: ${fields.join(", ")}` : "";
  return { title: "A task was updated", text: `${task}${changed}${boardSuffix(payload)}`, kind: "task" };
}

function describeComment(payload: Record<string, unknown>): NotificationText {
  const preview = typeof payload.comment_preview === "string" ? payload.comment_preview.replace(/\s+/g, " ").trim() : "";
  const quote = preview ? ` · “${preview}”` : "";
  return { title: "New comment", text: `${taskLabel(payload)}${quote}${boardSuffix(payload)}`, kind: "comment" };
}

function describeDeadline(payload: Record<string, unknown>, overdue: boolean): NotificationText {
  const task = taskLabel(payload);
  const deadline = typeof payload.deadline === "string" ? formatWhen(payload.deadline) : "";
  const when = deadline && deadline !== "—" ? ` · ${overdue ? "was due" : "due"} ${deadline}` : "";
  return {
    title: overdue ? "A task is overdue" : "A task is due soon",
    text: `${task}${when}${boardSuffix(payload)}`,
    kind: overdue ? "overdue" : "deadline",
  };
}

/** The sprint a payload is about, e.g. "Sprint 3". */
function sprintLabel(payload: Record<string, unknown>): string {
  const name = typeof payload.sprint_name === "string" ? payload.sprint_name.trim() : "";
  if (name) return name;
  const id = positiveInt(payload.sprint_id);
  return id !== null ? `Sprint ${id}` : "A sprint";
}

function describeSprintEnding(payload: Record<string, unknown>): NotificationText {
  // The end of a sprint is a calendar day stored at midnight UTC, so it is read in UTC:
  // west of Greenwich the local date would be the day before.
  const end = typeof payload.end_date === "string" ? new Date(payload.end_date) : null;
  const when =
    end && !Number.isNaN(end.getTime())
      ? ` · ends ${end.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}`
      : "";
  return { title: "A sprint is ending", text: `${sprintLabel(payload)}${when}${boardSuffix(payload)}`, kind: "sprint" };
}

function describeSprintFinish(payload: Record<string, unknown>): NotificationText {
  const name = sprintLabel(payload);
  const done = typeof payload.done === "number" ? payload.done : null;
  const notDone = typeof payload.not_done === "number" ? payload.not_done : null;
  const counts = done !== null && notDone !== null ? ` · ${done} done, ${notDone} not done` : "";
  return { title: "A sprint finished", text: `${name}${counts}${boardSuffix(payload)}`, kind: "sprint" };
}

/** Readable title and text for a notification, from the person who reads it. */
export function describeNotification(notification: AppNotification, userId: number | null): NotificationText {
  const payload = payloadOf(notification);
  switch (notification.type) {
    case "TASK_CHANGED":
      return describeTaskChange(payload, userId);
    case "TASK_COMMENTED":
      return describeComment(payload);
    case "TASK_DEADLINE_SOON":
      return describeDeadline(payload, false);
    case "TASK_OVERDUE":
      return describeDeadline(payload, true);
    case "SPRINT_FINISHED":
      return describeSprintFinish(payload);
    case "SPRINT_ENDING_SOON":
      return describeSprintEnding(payload);
    default:
      return { title: "Notification", text: "", kind: "other" };
  }
}

/** Which board a task or a sprint belongs to, for every board the user can see. */
export interface BoardIndex {
  tasks: Map<number, number>;
  sprints: Map<number, number>;
}

export type NotificationTarget =
  | { kind: "task"; taskId: number; boardId: number | null }
  | { kind: "sprint"; sprintId: number; boardId: number | null };

/**
 * What a notification points at. `boardId` is taken from the payload when the backend sends
 * `board_id`; otherwise it is `null` and has to be found with `resolveBoardId`.
 */
export function notificationTarget(notification: AppNotification): NotificationTarget | null {
  const payload = payloadOf(notification);
  const boardId = positiveInt(payload.board_id);
  if (notification.type === "SPRINT_FINISHED" || notification.type === "SPRINT_ENDING_SOON") {
    const sprintId = positiveInt(payload.sprint_id);
    return sprintId === null ? null : { kind: "sprint", sprintId, boardId };
  }
  const taskId = positiveInt(payload.task_id);
  return taskId === null ? null : { kind: "task", taskId, boardId };
}

export function resolveBoardId(target: NotificationTarget, index: BoardIndex): number | null {
  if (target.boardId !== null) return target.boardId;
  const found = target.kind === "task" ? index.tasks.get(target.taskId) : index.sprints.get(target.sprintId);
  return found ?? null;
}

/** The page to open for a notification once its board is known. */
export const targetPath = (target: NotificationTarget, boardId: number): string =>
  target.kind === "sprint" ? `/boards/${boardId}/sprints` : `/boards/${boardId}/list?task=${target.taskId}`;

/** Whole minutes left until `expiresAt`, never below 0. */
export function minutesLeft(expiresAt: string, now: number = Date.now()): number {
  const end = Date.parse(expiresAt);
  if (Number.isNaN(end)) return 0;
  return Math.max(0, Math.ceil((end - now) / 60_000));
}

/** The message a user sends to the bot to link their account. */
export const startCommand = (code: string): string => `/start ${code}`;

/** A t.me link that opens the bot with the code already filled in, or null without a bot name. */
export function botLink(username: string | undefined, code: string): string | null {
  const name = (username ?? "").trim().replace(/^@/, "");
  return /^[A-Za-z0-9_]{3,}$/.test(name) ? `https://t.me/${name}?start=${encodeURIComponent(code)}` : null;
}
