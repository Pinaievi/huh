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
      case NotificationType.TASK_COMMENTED:
        return this.taskCommented(record);
      case NotificationType.TASK_DEADLINE_SOON:
        return this.taskDeadline(record, "Скоро дедлайн");
      case NotificationType.TASK_OVERDUE:
        return this.taskDeadline(record, "Дедлайн прострочено");
      case NotificationType.SPRINT_FINISHED:
        return this.sprintFinished(record);
      case NotificationType.SPRINT_ENDING_SOON:
        return this.sprintEnding(record);
      default:
        return "<b>Нове сповіщення</b>";
    }
  }

  private taskChanged(payload: Record<string, unknown> | null): string {
    const changes = asRecord(payload?.changes);
    const displayChanges = asRecord(payload?.changes_display) ?? changes;
    const columnChange = changes ? readChange(changes, "columnId") : null;
    const created = columnChange?.[0] == null && columnChange?.[1] != null;
    const lines = [
      created ? "<b>Завдання створено</b>" : "<b>Завдання змінено</b>",
    ];
    const title = payload ? readString(payload, "task_title") : null;

    const reference = payload ? readString(payload, "task_ref") : null;
    lines.push(
      title
        ? `«${escapeHtml(title)}»${reference ? ` [${escapeHtml(reference)}]` : ""}`
        : (reference ?? `#${readNumber(payload, "task_id") ?? "?"}`),
    );

    const assignment = changes ? readChange(changes, "userId") : null;
    const assignmentText = assignment ? describeAssignment(assignment) : null;
    if (assignmentText) {
      lines.push(assignmentText);
    }

    if (displayChanges) {
      for (const [field, value] of Object.entries(displayChanges)) {
        if (field === "userId") {
          continue;
        }
        const change = readLooseChange(value) ?? readChange(changes, field);
        const line = change ? describeField(field, change) : null;
        if (line) {
          lines.push(line);
        }
      }
    }

    const board = payload ? readString(payload, "board_name") : null;
    if (board) {
      lines.push(`Дошка: ${escapeHtml(board)}`);
    }

    return lines.join("\n");
  }

  private taskDeadline(
    payload: Record<string, unknown> | null,
    heading: string,
  ): string {
    const lines = [`<b>${heading}</b>`];
    if (!payload) {
      return lines.join("\n");
    }

    const title = readString(payload, "task_title");
    const reference = readString(payload, "task_ref");
    lines.push(
      title
        ? `«${escapeHtml(title)}»${reference ? ` [${escapeHtml(reference)}]` : ""}`
        : (reference ?? `#${readNumber(payload, "task_id") ?? "?"}`),
    );

    const board = readString(payload, "board_name");
    if (board) {
      lines.push(`Дошка: ${escapeHtml(board)}`);
    }

    const deadline = readString(payload, "deadline");
    if (deadline) {
      lines.push(`Дедлайн: ${formatWhen(deadline)}`);
    }

    return lines.join("\n");
  }

  private taskCommented(payload: Record<string, unknown> | null): string {
    const lines = ["<b>Новий коментар</b>"];
    if (!payload) {
      return lines.join("\n");
    }
    const reference = readString(payload, "task_ref");
    if (reference) {
      lines.push(`[${escapeHtml(reference)}]`);
    }
    const preview = readString(payload, "comment_preview");
    if (preview) {
      lines.push(`«${escapeHtml(preview)}»`);
    }
    const board = readString(payload, "board_name");
    if (board) {
      lines.push(`Дошка: ${escapeHtml(board)}`);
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

    const board = readString(payload, "board_name");
    if (board) {
      lines.push(`Дошка: ${escapeHtml(board)}`);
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

  private sprintEnding(payload: Record<string, unknown> | null): string {
    const endDate = payload ? readString(payload, "end_date") : null;
    const today = new Date().toISOString().slice(0, 10);
    const ended =
      endDate !== null &&
      /^\d{4}-\d{2}-\d{2}$/.test(endDate) &&
      endDate < today;
    const lines = [
      ended
        ? "<b>Термін спринту настав</b>"
        : "<b>Спринт скоро завершується</b>",
    ];
    if (!payload) {
      return lines.join("\n");
    }

    const name = readString(payload, "sprint_name");
    if (name) {
      lines.push(`«${escapeHtml(name)}»`);
    }

    const board = readString(payload, "board_name");
    if (board) {
      lines.push(`Дошка: ${escapeHtml(board)}`);
    }

    if (endDate) {
      lines.push(`Завершення: ${formatWhen(endDate)}`);
    }

    return lines.join("\n");
  }
}

const FIELD_LABELS: Record<string, string> = {
  title: "Назва",
  description: "Опис",
  columnId: "Колонка",
  sprintId: "Спринт",
  parentTaskId: "Батьківська задача",
  estimateMinutes: "Оцінка (хв)",
  spentMinutes: "Витрачено (хв)",
  deadline: "Дедлайн",
  completedAt: "Завершення",
};

function describeField(
  field: string,
  change: [unknown, unknown],
): string | null {
  const label = FIELD_LABELS[field] ?? field;
  const [previous, next] = change;
  if (previous == null && next == null) {
    return null;
  }
  if (previous == null) {
    return `${label}: ${formatValue(next)}`;
  }
  if (next == null) {
    return `${label}: прибрано (${formatValue(previous)})`;
  }
  if (previous === next) {
    return null;
  }
  return `${label}: ${formatValue(previous)} → ${formatValue(next)}`;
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
  return readLooseChange(record?.[key]);
}

function readLooseChange(value: unknown): [unknown, unknown] | null {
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
  record: Record<string, unknown> | null,
  key: string,
): number | null {
  if (!record) {
    return null;
  }
  const value = record[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function formatValue(value: unknown): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    return formatWhen(value);
  }
  if (typeof value === "string") {
    const text = value.length > 180 ? `${value.slice(0, 177)}...` : value;
    return escapeHtml(text);
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return escapeHtml(String(value));
  }
  return "—";
}

function formatWhen(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return escapeHtml(value);
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return escapeHtml(value);
  }
  return escapeHtml(
    new Intl.DateTimeFormat("uk-UA", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date),
  );
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
