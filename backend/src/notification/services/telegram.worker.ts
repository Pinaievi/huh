import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { Worker } from "bullmq";
import { RedisConfig } from "../../config.js";
import { TELEGRAM_NOTIFICATION_QUEUE } from "../constants.js";
import { TelegramNotificationJob } from "../notification.types.js";
import { NotificationService } from "./notification.service.js";
import { TelegramService } from "./telegram.service.js";

@Injectable()
export class TelegramWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelegramWorker.name);
  private worker?: Worker<TelegramNotificationJob>;

  constructor(
    private readonly redisConfig: RedisConfig,
    private readonly telegramService: TelegramService,
    private readonly notificationService: NotificationService,
  ) {}

  onModuleInit() {
    this.worker = new Worker<TelegramNotificationJob>(
      TELEGRAM_NOTIFICATION_QUEUE,
      async (job) => {
        await this.telegramService.sendMessage(
          job.data.chatId,
          this.formatMessage(job.data),
        );
        await this.notificationService.markTelegramDelivered(
          job.data.notificationId,
        );
      },
      { connection: { ...this.redisConnection(), maxRetriesPerRequest: null } },
    );

    this.worker.on("failed", (job, error) => {
      if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
        void this.notificationService.markTelegramDeliveryFailed(
          job.data.notificationId,
        );
        this.logger.warn(
          `Telegram notification ${job.data.notificationId} failed permanently: ${error.message}`,
        );
      }
    });
  }

  async onModuleDestroy() {
    await this.worker?.close();
  }

  private formatMessage(data: TelegramNotificationJob): string {
    const payload =
      data.payload && typeof data.payload === "object"
        ? JSON.stringify(data.payload)
        : String(data.payload ?? "");

    return `${data.type ?? "NOTIFICATION"}\n${payload}`;
  }

  private redisConnection() {
    const url = new URL(this.redisConfig.REDIS_URL);
    return {
      host: url.hostname,
      port: Number(url.port || 6379),
      username: url.username || undefined,
      password: url.password || undefined,
      tls: url.protocol === "rediss:" ? {} : undefined,
    };
  }
}
