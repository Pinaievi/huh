import { Injectable, Logger } from "@nestjs/common";
import { TelegramLinkService } from "./telegram-link.service.js";
import { TelegramService } from "./telegram.service.js";

interface TelegramUpdate {
  message?: {
    text?: string;
    chat?: { id?: number | string };
  };
}

@Injectable()
export class TelegramBotService {
  private readonly logger = new Logger(TelegramBotService.name);

  constructor(
    private readonly telegramLinkService: TelegramLinkService,
    private readonly telegramService: TelegramService,
  ) {}

  async handleUpdate(update: unknown): Promise<void> {
    const message = this.getMessage(update);
    if (!message?.text || message.chat?.id === undefined) {
      return;
    }

    const match = message.text.match(/^\/start(?:@\w+)?\s+(\S+)$/);
    if (!match) {
      return;
    }

    const code = match[1];
    if (!code) {
      return;
    }

    const chatId = String(message.chat.id);
    try {
      await this.telegramLinkService.confirmToken(code, chatId);
    } catch (error) {
      this.logger.warn(
        `Telegram link confirmation failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      await this.telegramService.sendMessage(
        chatId,
        "Код підключення недійсний або вже прострочений.",
      );
      return;
    }

    try {
      await this.telegramService.sendMessage(
        chatId,
        "Telegram успішно підключено до вашого акаунта.",
      );
    } catch (error) {
      this.logger.warn(
        `Telegram confirmation message failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private getMessage(update: unknown): TelegramUpdate["message"] {
    if (!update || typeof update !== "object") {
      return undefined;
    }

    const message = (update as TelegramUpdate).message;
    return message && typeof message === "object" ? message : undefined;
  }
}
