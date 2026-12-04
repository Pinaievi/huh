import { Injectable, NotFoundException, Inject } from "@nestjs/common";
import {
  NotificationChannel,
  NotificationStatus,
  NotificationType,
  Prisma,
} from "@prisma/client";
import { Queue } from "bullmq";
import { Observable, Subject, filter, map } from "rxjs";
import { PrismaService } from "../../database/prisma.service.js";
import { TELEGRAM_QUEUE } from "../constants.js";
import { TelegramNotificationJob } from "../notification.types.js";

const notificationSelect = {
  id: true,
  type: true,
  payload: true,
  channel: true,
  status: true,
  readAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.NotificationSelect;

@Injectable()
export class NotificationService {
  private readonly streams = new Map<number, Subject<unknown>>();

  constructor(
    private readonly prisma: PrismaService,
    @Inject(TELEGRAM_QUEUE)
    private readonly telegramQueue: Queue<TelegramNotificationJob>,
  ) {}

  async create(
    userId: number,
    type: NotificationType | null,
    payload: Prisma.InputJsonValue,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { notificationChannel: true, telegramChatId: true },
    });

    if (!user) {
      throw new NotFoundException("User not found");
    }

    const shouldUseTelegram =
      user.notificationChannel === NotificationChannel.TELEGRAM &&
      Boolean(user.telegramChatId);
    const channel = shouldUseTelegram
      ? NotificationChannel.TELEGRAM
      : NotificationChannel.WEB;

    const notification = await this.prisma.notification.create({
      data: {
        userId,
        type,
        payload,
        channel,
      },
      select: notificationSelect,
    });
    this.streams.get(userId)?.next(notification);

    if (shouldUseTelegram && user.telegramChatId) {
      try {
        await this.telegramQueue.add(
          `notification-${notification.id}`,
          {
            notificationId: notification.id,
            chatId: user.telegramChatId,
            type,
            payload,
          },
          { attempts: 3, backoff: { type: "exponential", delay: 1_000 } },
        );
      } catch {
        await this.markTelegramDeliveryFailed(notification.id);
        return {
          ...notification,
          channel: NotificationChannel.WEB,
          status: NotificationStatus.FAILED,
        };
      }
    }

    return notification;
  }

  stream(userId: number): Observable<{ data: unknown }> {
    let subject = this.streams.get(userId);
    if (!subject) {
      subject = new Subject<unknown>();
      this.streams.set(userId, subject);
    }
    return subject.asObservable().pipe(
      filter((notification) => notification !== undefined),
      map((data) => ({ data })),
    );
  }

  findAll(userId: number) {
    return this.prisma.notification.findMany({
      where: { userId, channel: NotificationChannel.WEB },
      select: notificationSelect,
      orderBy: { createdAt: "desc" },
    });
  }

  async findOne(userId: number, notificationId: number) {
    const notification = await this.prisma.notification.findFirst({
      where: {
        id: notificationId,
        userId,
        channel: NotificationChannel.WEB,
      },
      select: notificationSelect,
    });

    if (!notification) {
      throw new NotFoundException("Notification not found");
    }

    return notification;
  }

  async markAsRead(userId: number, notificationId: number) {
    await this.findOne(userId, notificationId);

    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: new Date() },
      select: notificationSelect,
    });
  }

  async markAllAsRead(userId: number) {
    const result = await this.prisma.notification.updateMany({
      where: {
        userId,
        channel: NotificationChannel.WEB,
        readAt: null,
      },
      data: { readAt: new Date() },
    });

    return { updatedCount: result.count };
  }

  async markTelegramDeliveryFailed(notificationId: number) {
    await this.prisma.notification.updateMany({
      where: {
        id: notificationId,
        status: NotificationStatus.PENDING,
      },
      data: {
        channel: NotificationChannel.WEB,
        status: NotificationStatus.FAILED,
      },
    });
  }

  async markTelegramDelivered(notificationId: number) {
    await this.prisma.notification.updateMany({
      where: {
        id: notificationId,
        status: NotificationStatus.PENDING,
      },
      data: { status: NotificationStatus.DELIVERED },
    });
  }
}
