import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { BoardColumnKind, NotificationType, Prisma } from "@prisma/client";
import { PrismaService } from "src/database/prisma.service";
import { NotificationService } from "src/notification/services/notification.service";
import {
  REMINDER_BATCH,
  REMINDER_SOON_WINDOW_MS,
} from "src/shared/constants/reminders";

const reminderSelect = {
  id: true,
  issueNumber: true,
  boardId: true,
  creatorId: true,
  title: true,
  deadline: true,
  board: {
    select: {
      name: true,
      code: true,
    },
  },
  assignees: {
    select: {
      userId: true,
    },
  },
} satisfies Prisma.TaskSelect;

type ReminderTask = Prisma.TaskGetPayload<{ select: typeof reminderSelect }>;
type ReminderKind = "soon" | "overdue";

@Injectable()
export class DeadlineReminderService {
  private readonly logger = new Logger(DeadlineReminderService.name);

  constructor(
    private readonly prismaService: PrismaService,
    private readonly notificationService: NotificationService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async tick(): Promise<void> {
    const now = new Date();
    await this.dispatch("soon", now);
    await this.dispatch("overdue", now);
  }

  private async dispatch(kind: ReminderKind, now: Date): Promise<void> {
    const soonUntil = new Date(now.getTime() + REMINDER_SOON_WINDOW_MS);
    const tasks = await this.prismaService.task.findMany({
      where: {
        completedAt: null,
        column: { kind: { not: BoardColumnKind.DONE } },
        ...(kind === "soon"
          ? {
              deadlineSoonSentAt: null,
              deadline: { gt: now, lte: soonUntil },
            }
          : {
              overdueSentAt: null,
              deadline: { lte: now },
            }),
      },
      select: reminderSelect,
      orderBy: { deadline: "asc" },
      take: REMINDER_BATCH,
    });

    for (const task of tasks) {
      try {
        await this.sendOne(kind, task, now);
      } catch (error) {
        const trace = error instanceof Error ? error.stack : String(error);
        this.logger.error(
          `Deadline reminder failed for task ${task.id}`,
          trace,
        );
      }
    }
  }

  private async sendOne(
    kind: ReminderKind,
    task: ReminderTask,
    now: Date,
  ): Promise<void> {
    if (!task.deadline) {
      return;
    }

    const sentAtField =
      kind === "soon" ? "deadlineSoonSentAt" : "overdueSentAt";
    const claimed = await this.prismaService.task.updateMany({
      where: {
        id: task.id,
        completedAt: null,
        [sentAtField]: null,
        column: { kind: { not: BoardColumnKind.DONE } },
        deadline:
          kind === "soon"
            ? {
                gt: now,
                lte: new Date(now.getTime() + REMINDER_SOON_WINDOW_MS),
              }
            : { lte: now },
      },
      data: { [sentAtField]: now },
    });
    if (claimed.count !== 1) {
      return;
    }

    const recipients = new Set<number>([task.creatorId]);
    for (const assignee of task.assignees) {
      recipients.add(assignee.userId);
    }

    try {
      await Promise.all(
        [...recipients].map((userId) =>
          this.notificationService.create(
            userId,
            kind === "soon"
              ? NotificationType.TASK_DEADLINE_SOON
              : NotificationType.TASK_OVERDUE,
            {
              board_id: task.boardId,
              board_name: task.board.name,
              task_id: task.id,
              task_ref: `${task.board.code}-${task.issueNumber}`,
              task_title: task.title,
              deadline: task.deadline!.toISOString(),
            },
          ),
        ),
      );
    } catch (error) {
      await this.prismaService.task.updateMany({
        where: { id: task.id, [sentAtField]: now },
        data: { [sentAtField]: null },
      });
      throw error;
    }
  }
}
