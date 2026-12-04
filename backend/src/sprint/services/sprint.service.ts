import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  BoardColumnKind,
  NotificationType,
  Prisma,
  SprintStatus,
} from "@prisma/client";
import { PrismaService } from "src/database/prisma.service";
import { NotificationService } from "src/notification/services/notification.service";
import {
  AdvisoryLockNamespace,
  lockAdvisory,
} from "src/shared/utils/advisory-lock";
import { sameJsonValue } from "src/shared/utils/json-value";
import { CreateSprintDto } from "../dto/create-sprint.dto";
import { UpdateSprintDto } from "../dto/update-sprint.dto";

const sprintSelect = {
  id: true,
  boardId: true,
  name: true,
  startDate: true,
  endDate: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  board: {
    select: {
      name: true,
    },
  },
} satisfies Prisma.SprintSelect;

@Injectable()
export class SprintService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly notificationService: NotificationService,
  ) {}

  create(boardId: number, dto: CreateSprintDto) {
    return this.prismaService.$transaction(async (transaction) => {
      await lockAdvisory(transaction, AdvisoryLockNamespace.sprints, boardId);
      this.validateDates(dto.startDate, dto.endDate);
      await this.ensureSingleActive(transaction, boardId, dto.status);
      return transaction.sprint.create({
        data: { boardId, ...dto },
        select: sprintSelect,
      });
    });
  }

  findAll(boardId: number) {
    return this.prismaService.sprint.findMany({
      where: { boardId },
      select: sprintSelect,
      orderBy: { startDate: "asc" },
    });
  }

  async findOne(boardId: number, sprintId: number) {
    const sprint = await this.prismaService.sprint.findFirst({
      where: { id: sprintId, boardId },
      select: sprintSelect,
    });

    if (!sprint) {
      throw new NotFoundException("Sprint not found");
    }

    return sprint;
  }

  async update(boardId: number, sprintId: number, dto: UpdateSprintDto) {
    const updated = await this.prismaService.$transaction(
      async (transaction) => {
        await lockAdvisory(transaction, AdvisoryLockNamespace.sprints, boardId);
        const sprint = await transaction.sprint.findFirst({
          where: { id: sprintId, boardId },
          select: { startDate: true, endDate: true, status: true },
        });
        if (!sprint) {
          throw new NotFoundException("Sprint not found");
        }
        this.validateDates(
          dto.startDate === undefined ? sprint.startDate : dto.startDate,
          dto.endDate === undefined ? sprint.endDate : dto.endDate,
        );
        await this.ensureSingleActive(
          transaction,
          boardId,
          dto.status,
          sprintId,
        );
        const saved = await transaction.sprint.update({
          where: { id: sprintId },
          data: {
            ...dto,
            ...(dto.endDate !== undefined &&
            !sameJsonValue(sprint.endDate, dto.endDate)
              ? { endingSoonSentAt: null }
              : {}),
          },
          select: sprintSelect,
        });
        const report =
          dto.status === SprintStatus.COMPLETED &&
          sprint.status !== SprintStatus.COMPLETED
            ? await this.saveReport(transaction, boardId, saved)
            : null;
        return { saved, report };
      },
    );

    if (updated.report) {
      await this.notifySprintFinished(boardId, updated.saved, updated.report);
    }

    return updated.saved;
  }

  async getReport(boardId: number, sprintId: number) {
    const sprint = await this.prismaService.sprint.findFirst({
      where: { id: sprintId, boardId },
      select: {
        id: true,
        boardId: true,
        name: true,
        startDate: true,
        endDate: true,
        status: true,
        report: {
          select: { payload: true, createdAt: true },
        },
      },
    });

    if (!sprint) {
      throw new NotFoundException("Sprint not found");
    }
    if (!sprint.report && sprint.status === SprintStatus.COMPLETED) {
      const payload = await this.prismaService.$transaction((transaction) =>
        this.saveReport(transaction, boardId, sprint),
      );
      return { ...payload, createdAt: new Date() };
    }
    if (
      !sprint.report ||
      typeof sprint.report.payload !== "object" ||
      sprint.report.payload === null ||
      Array.isArray(sprint.report.payload)
    ) {
      throw new NotFoundException("Sprint report not found");
    }

    return {
      ...sprint.report.payload,
      createdAt: sprint.report.createdAt,
    };
  }

  async delete(boardId: number, sprintId: number): Promise<void> {
    await this.findOne(boardId, sprintId);
    await this.prismaService.sprint.delete({ where: { id: sprintId } });
  }

  private async saveReport(
    transaction: Prisma.TransactionClient,
    boardId: number,
    sprint: {
      id: number;
      name: string | null;
      startDate: Date | null;
      endDate: Date | null;
    },
  ) {
    const tasks = await transaction.task.findMany({
      where: { boardId, sprintId: sprint.id },
      select: {
        id: true,
        title: true,
        estimateMinutes: true,
        spentMinutes: true,
        description: true,
        column: { select: { kind: true } },
        assignees: {
          select: {
            userId: true,
            user: {
              select: {
                id: true,
                username: true,
                email: true,
              },
            },
          },
        },
      },
      orderBy: { id: "asc" },
    });
    const doneTasks = tasks.filter(
      (task) => task.column.kind === BoardColumnKind.DONE,
    ).length;
    const payload = {
      sprintId: sprint.id,
      boardId,
      name: sprint.name,
      startDate: sprint.startDate?.toISOString() ?? null,
      endDate: sprint.endDate?.toISOString() ?? null,
      totalTasks: tasks.length,
      doneTasks,
      notDoneTasks: tasks.length - doneTasks,
      estimateMinutes: tasks.reduce(
        (sum, task) => sum + (task.estimateMinutes ?? 0),
        0,
      ),
      spentMinutes: tasks.reduce((sum, task) => sum + task.spentMinutes, 0),
      tasks: tasks.map((task) => ({
        id: task.id,
        title: task.title,
        description: task.description,
        estimateMinutes: task.estimateMinutes,
        spentMinutes: task.spentMinutes,
        completed: task.column.kind === BoardColumnKind.DONE,
        columnKind: task.column.kind,
        assignees: task.assignees,
      })),
    };

    await transaction.sprintReport.upsert({
      where: { sprintId: sprint.id },
      create: { sprintId: sprint.id, payload },
      update: { payload, createdAt: new Date() },
    });

    return payload;
  }

  private async notifySprintFinished(
    boardId: number,
    sprint: { id: number; name: string | null; board: { name: string | null } },
    stats: { doneTasks: number; notDoneTasks: number },
  ) {
    const members = await this.prismaService.boardMember.findMany({
      where: { boardId },
      select: { userId: true },
    });

    await Promise.all(
      members.map((member) =>
        this.notificationService.create(
          member.userId,
          NotificationType.SPRINT_FINISHED,
          {
            board_id: boardId,
            board_name: sprint.board.name,
            sprint_id: sprint.id,
            sprint_name: sprint.name,
            done: stats.doneTasks,
            not_done: stats.notDoneTasks,
          },
        ),
      ),
    );
  }

  private validateDates(
    startDate: string | Date | null | undefined,
    endDate: string | Date | null | undefined,
  ) {
    if (startDate && endDate && new Date(endDate) < new Date(startDate)) {
      throw new ConflictException("Sprint end date cannot precede start date");
    }
  }

  private async ensureSingleActive(
    transaction: Prisma.TransactionClient,
    boardId: number,
    status: string | undefined,
    excludedSprintId?: number,
  ) {
    if (status !== "ACTIVE") {
      return;
    }
    const active = await transaction.sprint.findFirst({
      where: {
        boardId,
        status: "ACTIVE",
        ...(excludedSprintId === undefined
          ? {}
          : { id: { not: excludedSprintId } }),
      },
      select: { id: true },
    });
    if (active) {
      throw new ConflictException("Only one sprint can be active at a time");
    }
  }
}
