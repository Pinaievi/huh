import type { AppNotification } from "../api/notifications";

export interface NotificationText {
  title: string;
  text: string;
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
};

export const unreadCount = (items: AppNotification[]): number =>
  items.reduce((count, item) => (item.readAt === null ? count + 1 : count), 0);

/** The task a TASK_CHANGED payload is about, e.g. "Fix login" or "Task 7". */
function taskLabel(payload: Record<string, unknown>): string {
  const title = typeof payload.task_title === "string" ? payload.task_title.trim() : "";
  if (title) return title;
  return typeof payload.task_id === "number" ? `Task ${payload.task_id}` : "A task";
}

function describeTaskChange(payload: Record<string, unknown>, userId: number | null): NotificationText {
  const task = taskLabel(payload);
  const changes = isRecord(payload.changes) ? payload.changes : {};
  const assignee = changes.userId;

  if (Array.isArray(assignee)) {
    const [from, to] = assignee;
    if (to === userId && userId !== null) return { title: "You were assigned to a task", text: task };
    if (from === userId && userId !== null && to === null) {
      return { title: "You were removed from a task", text: task };
    }
  }

  const fields = Object.keys(changes).map((key) => FIELD_LABELS[key] ?? key);
  return {
    title: "A task was updated",
    text: fields.length > 0 ? `${task} · changed: ${fields.join(", ")}` : task,
  };
}

function describeSprintFinish(payload: Record<string, unknown>): NotificationText {
  const name = typeof payload.sprint_name === "string" && payload.sprint_name.trim() !== ""
    ? payload.sprint_name.trim()
    : typeof payload.sprint_id === "number"
      ? `Sprint ${payload.sprint_id}`
      : "A sprint";
  const done = typeof payload.done === "number" ? payload.done : null;
  const notDone = typeof payload.not_done === "number" ? payload.not_done : null;
  if (done === null || notDone === null) return { title: "A sprint finished", text: name };
  return { title: "A sprint finished", text: `${name} · ${done} done, ${notDone} not done` };
}

/** Readable title and text for a notification, from the person who reads it. */
export function describeNotification(notification: AppNotification, userId: number | null): NotificationText {
  const payload = isRecord(notification.payload) ? notification.payload : {};
  if (notification.type === "TASK_CHANGED") return describeTaskChange(payload, userId);
  if (notification.type === "SPRINT_FINISHED") return describeSprintFinish(payload);
  return { title: "Notification", text: "" };
}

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
