import {
  Controller,
  ForbiddenException,
  Headers,
  Post,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { Public } from "../../shared/decorators/public.decorator.js";
import { TelegramConfig } from "../../config.js";
import { TelegramBotService } from "../services/telegram-bot.service.js";

@Controller("telegram")
export class TelegramWebhookController {
  constructor(
    private readonly telegramConfig: TelegramConfig,
    private readonly telegramBotService: TelegramBotService,
  ) {}

  @Public()
  @Post("webhook")
  async handle(
    @Req() request: Request,
    @Headers("x-telegram-bot-api-secret-token") secret?: string,
  ) {
    if (
      this.telegramConfig.WEBHOOK_SECRET &&
      secret !== this.telegramConfig.WEBHOOK_SECRET
    ) {
      throw new ForbiddenException();
    }

    await this.telegramBotService.handleUpdate(request.body);
    return { ok: true };
  }
}
