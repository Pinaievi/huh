import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { NotificationType, Prisma, SprintStatus } from "@prisma/client";
import { PrismaService } from "src/database/prisma.service";
import { NotificationService } from "src/notification/services/notification.service";
import {
  REMINDER_BATCH,
  REMINDER_SOON_WINDOW_MS,
} from "src/shared/constants/reminders";

const reminderSelect = {
  id: true,
  boardId: true,
  name: true,
  endDate: true,
  board: {
    select: {
      name: true,
    },
  },
} satisfies Prisma.SprintSelect;

type ReminderSprint = Prisma.SprintGetPayload<{
  select: typeof reminderSelect;
}>;

@Injectable()
export class SprintReminderService {
  private readonly logger = new Logger(SprintReminderService.name);

  constructor(
    private readonly prismaService: PrismaService,
    private readonly notificationService: NotificationService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async tick(): Promise<void> {
    const now = new Date();
    const soonUntil = new Date(now.getTime() + REMINDER_SOON_WINDOW_MS);
    const sprints = await this.prismaService.sprint.findMany({
      where: {
        status: SprintStatus.ACTIVE,
        endingSoonSentAt: null,
        endDate: { lte: soonUntil },
      },
      select: reminderSelect,
      orderBy: { endDate: "asc" },
      take: REMINDER_BATCH,
    });

    for (const sprint of sprints) {
      try {
        await this.sendOne(sprint, now, soonUntil);
      } catch (error) {
        const trace = error instanceof Error ? error.stack : String(error);
        this.logger.error(
          `Sprint end reminder failed for sprint ${sprint.id}`,
          trace,
        );
      }
    }
  }

  private async sendOne(
    sprint: ReminderSprint,
    now: Date,
    soonUntil: Date,
  ): Promise<void> {
    if (!sprint.endDate) {
      return;
    }

    const endOfDay = new Date(
      Date.UTC(
        sprint.endDate.getUTCFullYear(),
        sprint.endDate.getUTCMonth(),
        sprint.endDate.getUTCDate(),
        23,
        59,
        59,
        999,
      ),
    );

    const claimed = await this.prismaService.sprint.updateMany({
      where: {
        id: sprint.id,
        status: SprintStatus.ACTIVE,
        endingSoonSentAt: null,
        endDate: { lte: soonUntil },
      },
      data: { endingSoonSentAt: now },
    });
    if (claimed.count !== 1) {
      return;
    }

    const members = await this.prismaService.boardMember.findMany({
      where: { boardId: sprint.boardId },
      select: { userId: true },
    });

    try {
      await Promise.all(
        members.map((member) =>
          this.notificationService.create(
            member.userId,
            NotificationType.SPRINT_ENDING_SOON,
            {
              board_id: sprint.boardId,
              board_name: sprint.board.name,
              sprint_id: sprint.id,
              sprint_name: sprint.name,
              end_date: endOfDay.toISOString().slice(0, 10),
            },
          ),
        ),
      );
    } catch (error) {
      await this.prismaService.sprint.updateMany({
        where: { id: sprint.id, endingSoonSentAt: now },
        data: { endingSoonSentAt: null },
      });
      throw error;
    }
  }
}
