import { Injectable } from "@nestjs/common";
import { NotificationType } from "@prisma/client";
import {
  TelegramNotificationJob,
  TelegramOutgoingMessage,
} from "../notification.types.js";

@Injectable()
export class TelegramMessageMapper {
  map(
    notification: Pick<TelegramNotificationJob, "type" | "payload">,
  ): TelegramOutgoingMessage {
    return {
      text: this.render(notification.type, notification.payload),
      parseMode: "HTML",
    };
  }

  private render(type: NotificationType | null, payload: unknown): string {
    const record = asRecord(payload);

    switch (type) {
      case NotificationType.TASK_CHANGED:
        return this.taskChanged(record);
      case NotificationType.SPRINT_FINISHED:
        return this.sprintFinished(record);
      default:
        return "<b>Нове сповіщення</b>";
    }
  }

  private taskChanged(payload: Record<string, unknown> | null): string {
    const lines = ["<b>Завдання змінено</b>"];
    const title = payload ? readString(payload, "task_title") : null;

    if (title) {
      lines.push(`«${escapeHtml(title)}»`);
    }

    const change = payload ? readChange(payload.changes, "userId") : null;
    const assignment = change ? describeAssignment(change) : null;
    if (assignment) {
      lines.push(assignment);
    }

    return lines.join("\n");
  }

  private sprintFinished(payload: Record<string, unknown> | null): string {
    const lines = ["<b>Спринт завершено</b>"];
    if (!payload) {
      return lines.join("\n");
    }

    const name = readString(payload, "sprint_name");
    if (name) {
      lines.push(`«${escapeHtml(name)}»`);
    }

    const done = readNumber(payload, "done");
    const notDone = readNumber(payload, "not_done");
    if (done !== null) {
      lines.push(`Виконано: ${done}`);
    }
    if (notDone !== null) {
      lines.push(`Не виконано: ${notDone}`);
    }

    return lines.join("\n");
  }
}

function describeAssignment(change: [unknown, unknown]): string | null {
  const [previous, next] = change;
  if (previous == null && next != null) {
    return "Вас призначено виконавцем.";
  }
  if (previous != null && next == null) {
    return "Вас знято з виконавців.";
  }
  if (previous !== next) {
    return "Виконавця змінено.";
  }
  return null;
}

function readChange(changes: unknown, key: string): [unknown, unknown] | null {
  const record = asRecord(changes);
  const value = record?.[key];
  if (!Array.isArray(value) || value.length < 2) {
    return null;
  }
  return [value[0], value[1]];
}

function readString(
  record: Record<string, unknown>,
  key: string,
): string | null {
  const value = record[key];
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function readNumber(
  record: Record<string, unknown>,
  key: string,
): number | null {
  const value = record[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
