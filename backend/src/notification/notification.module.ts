import { Module } from "@nestjs/common";
import { Queue } from "bullmq";
import { RedisConfig, TelegramConfig } from "../config.js";
import { DatabaseModule } from "../database/database.module.js";
import { TELEGRAM_NOTIFICATION_QUEUE, TELEGRAM_QUEUE } from "./constants.js";
import { NotificationController } from "./controllers/notification.controller.js";
import { TelegramWebhookController } from "./controllers/telegram-webhook.controller.js";
import { TelegramMessageMapper } from "./mappers/telegram-message.mapper.js";
import { TelegramNotificationJob } from "./notification.types.js";
import { NotificationService } from "./services/notification.service.js";
import { TelegramService } from "./services/telegram.service.js";
import { TelegramBotService } from "./services/telegram-bot.service.js";
import { TelegramLinkService } from "./services/telegram-link.service.js";
import { TelegramWorker } from "./services/telegram.worker.js";

@Module({
  imports: [DatabaseModule],
  controllers: [NotificationController, TelegramWebhookController],
  providers: [
    RedisConfig,
    TelegramConfig,
    TelegramService,
    TelegramMessageMapper,
    TelegramLinkService,
    TelegramBotService,
    NotificationService,
    TelegramWorker,
    {
      provide: TELEGRAM_QUEUE,
      inject: [RedisConfig],
      useFactory: (redisConfig: RedisConfig) => {
        const url = new URL(redisConfig.REDIS_URL);
        return new Queue<TelegramNotificationJob>(TELEGRAM_NOTIFICATION_QUEUE, {
          connection: {
            host: url.hostname,
            port: Number(url.port || 6379),
            username: url.username || undefined,
            password: url.password || undefined,
            tls: url.protocol === "rediss:" ? {} : undefined,
          },
        });
      },
    },
  ],
  exports: [NotificationService],
})
export class NotificationModule {}
