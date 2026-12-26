import { api } from "./client";

export type NotificationType =
  | "TASK_CHANGED"
  | "TASK_COMMENTED"
  | "SPRINT_FINISHED"
  | "TASK_DEADLINE_SOON"
  | "TASK_OVERDUE"
  | "SPRINT_ENDING_SOON";

export interface AppNotification {
  id: number;
  type: NotificationType | null;
  /** Shape depends on `type`; read it with `describeNotification`. */
  payload: unknown;
  channel: "WEB" | "TELEGRAM" | null;
  status: "PENDING" | "DELIVERED" | "FAILED";
  readAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TelegramLink {
  /** Sent to the bot as `/start <code>`. */
  code: string;
  expiresAt: string;
}

export interface TelegramStatus {
  connected: boolean;
  telegramChatId: string | null;
}

export const listNotifications = () => api<AppNotification[]>("GET", "/notifications");

export const markNotificationRead = (id: number) =>
  api<AppNotification>("PATCH", `/notifications/${id}/read`);

export const markAllNotificationsRead = () =>
  api<{ updatedCount: number }>("PATCH", "/notifications/read");

export const createTelegramLink = () => api<TelegramLink>("POST", "/notifications/telegram/link");

export const getTelegramStatus = () => api<TelegramStatus>("GET", "/notifications/telegram/status");

export const unlinkTelegram = () => api<TelegramStatus>("DELETE", "/notifications/telegram");
