import {
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Sse,
} from "@nestjs/common";
import { User } from "../../shared/decorators/user.decorator.js";
import { ParseInt32Pipe } from "../../shared/pipes/parse-int32.pipe.js";
import { TelegramLinkService } from "../services/telegram-link.service.js";
import { NotificationService } from "../services/notification.service.js";

@Controller("notifications")
export class NotificationController {
  constructor(
    private readonly notificationService: NotificationService,
    private readonly telegramLinkService: TelegramLinkService,
  ) {}

  @Post("telegram/link")
  createTelegramLink(@User("id") userId: number) {
    return this.telegramLinkService.createToken(userId);
  }

  @Get("telegram/status")
  telegramStatus(@User("id") userId: number) {
    return this.telegramLinkService.status(userId);
  }

  @Delete("telegram")
  unlinkTelegram(@User("id") userId: number) {
    return this.telegramLinkService.unlink(userId);
  }

  @Get()
  findAll(@User("id") userId: number) {
    return this.notificationService.findAll(userId);
  }

  @Sse("stream")
  stream(@User("id") userId: number) {
    return this.notificationService.stream(userId);
  }

  @Get(":notificationId")
  findOne(
    @User("id") userId: number,
    @Param("notificationId", ParseInt32Pipe) notificationId: number,
  ) {
    return this.notificationService.findOne(userId, notificationId);
  }

  @Patch("read")
  markAllAsRead(@User("id") userId: number) {
    return this.notificationService.markAllAsRead(userId);
  }

  @Patch(":notificationId/read")
  markAsRead(
    @User("id") userId: number,
    @Param("notificationId", ParseInt32Pipe) notificationId: number,
  ) {
    return this.notificationService.markAsRead(userId, notificationId);
  }
}
