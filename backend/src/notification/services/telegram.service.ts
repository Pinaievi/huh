import { Injectable } from "@nestjs/common";
import { TelegramConfig } from "../../config.js";
import { TelegramParseMode } from "../notification.types.js";

@Injectable()
export class TelegramService {
  constructor(private readonly telegramConfig: TelegramConfig) {}

  async sendMessage(
    chatId: string,
    text: string,
    parseMode?: TelegramParseMode,
  ): Promise<void> {
    const response = await fetch(
      `https://api.telegram.org/bot${this.telegramConfig.BOT_TOKEN}/sendMessage`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          ...(parseMode ? { parse_mode: parseMode } : {}),
        }),
      },
    );

    if (!response.ok) {
      const details = await response.text();
      throw new Error(`Telegram API returned ${response.status}: ${details}`);
    }

    const result = (await response.json()) as {
      ok?: boolean;
      description?: string;
    };
    if (!result.ok) {
      throw new Error(
        result.description ?? "Telegram API rejected the message",
      );
    }
  }
}
