import { NotificationType } from "@prisma/client";

export interface TelegramNotificationJob {
  notificationId: number;
  chatId: string;
  type: NotificationType | null;
  payload: unknown;
}
