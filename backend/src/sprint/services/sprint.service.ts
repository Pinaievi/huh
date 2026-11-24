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
          data: dto,
          select: sprintSelect,
        });
        return { saved, previousStatus: sprint.status };
      },
    );

    if (
      dto.status === SprintStatus.COMPLETED &&
      updated.previousStatus !== SprintStatus.COMPLETED
    ) {
      await this.notifySprintFinished(boardId, updated.saved);
    }

    return updated.saved;
  }

  async delete(boardId: number, sprintId: number): Promise<void> {
    await this.findOne(boardId, sprintId);
    await this.prismaService.sprint.delete({ where: { id: sprintId } });
  }

  private async notifySprintFinished(
    boardId: number,
    sprint: { id: number; name: string | null },
  ) {
    const [tasks, members] = await Promise.all([
      this.prismaService.task.findMany({
        where: { boardId, sprintId: sprint.id },
        select: { column: { select: { kind: true } } },
      }),
      this.prismaService.boardMember.findMany({
        where: { boardId },
        select: { userId: true },
      }),
    ]);
    const done = tasks.filter(
      (task) => task.column.kind === BoardColumnKind.DONE,
    ).length;

    await Promise.all(
      members.map((member) =>
        this.notificationService.create(
          member.userId,
          NotificationType.SPRINT_FINISHED,
          {
            sprint_id: sprint.id,
            sprint_name: sprint.name,
            done,
            not_done: tasks.length - done,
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
