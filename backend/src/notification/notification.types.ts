import { NotificationType } from "@prisma/client";

export type TelegramParseMode = "HTML";

export interface TelegramNotificationJob {
  notificationId: number;
  chatId: string;
  type: NotificationType | null;
  payload: unknown;
}

export interface TelegramOutgoingMessage {
  text: string;
  parseMode: TelegramParseMode;
}
