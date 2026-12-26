import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  BoardColumnKind,
  BoardRole,
  NotificationType,
  Prisma,
} from "@prisma/client";
import { PrismaService } from "src/database/prisma.service";
import { NotificationService } from "src/notification/services/notification.service";
import {
  AdvisoryLockNamespace,
  lockAdvisory,
} from "src/shared/utils/advisory-lock";
import {
  JsonScalar,
  sameJsonValue,
  toJsonScalar,
} from "src/shared/utils/json-value";
import { CreateTaskDto } from "../dto/create-task.dto";
import { UpdateTaskDto } from "../dto/update-task.dto";

const positionTransactionOptions = {
  maxWait: 10_000,
  timeout: 10_000,
} as const;

const taskSelect = {
  id: true,
  boardId: true,
  issueNumber: true,
  columnId: true,
  sprintId: true,
  creatorId: true,
  parentTaskId: true,
  title: true,
  description: true,
  estimateMinutes: true,
  spentMinutes: true,
  deadline: true,
  position: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
  board: {
    select: {
      name: true,
      code: true,
    },
  },
  column: {
    select: {
      id: true,
      name: true,
      kind: true,
    },
  },
  sprint: {
    select: {
      name: true,
    },
  },
  parentTask: {
    select: {
      id: true,
      title: true,
    },
  },
  assignees: {
    select: {
      id: true,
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
  _count: {
    select: {
      comments: true,
    },
  },
} satisfies Prisma.TaskSelect;

const CREATED_FIELDS = [
  "title",
  "description",
  "columnId",
  "sprintId",
  "parentTaskId",
  "estimateMinutes",
  "deadline",
] as const;

const UPDATED_FIELDS = [
  ...CREATED_FIELDS,
  "spentMinutes",
  "completedAt",
] as const;

type TaskChanges = Record<string, [JsonScalar, JsonScalar]>;

@Injectable()
export class TaskService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly notificationService: NotificationService,
  ) {}

  async create(boardId: number, userId: number, dto: CreateTaskDto) {
    await this.ensureMember(boardId, userId);
    await this.ensureTaskRelations(boardId, dto);
    await this.ensureDoneTransition(
      boardId,
      dto.parentTaskId ?? null,
      dto.columnId,
    );

    const created = await this.prismaService.$transaction(
      async (transaction) => {
        await lockAdvisory(
          transaction,
          AdvisoryLockNamespace.taskPositions,
          boardId,
        );
        const count = await transaction.task.count({
          where: { boardId, columnId: dto.columnId },
        });
        const position = Math.min(dto.position ?? count, count);
        const offset = count + 1_000_000;

        await transaction.task.updateMany({
          where: {
            boardId,
            columnId: dto.columnId,
            position: { gte: position },
          },
          data: { position: { increment: offset } },
        });
        await transaction.task.updateMany({
          where: {
            boardId,
            columnId: dto.columnId,
            position: { gte: position + offset },
          },
          data: { position: { decrement: offset - 1 } },
        });

        const targetColumnKind =
          await transaction.boardColumn.findUniqueOrThrow({
            where: { id: dto.columnId },
            select: { kind: true },
          });
        const board = await transaction.board.update({
          where: { id: boardId },
          data: { nextTaskNumber: { increment: 1 } },
          select: { nextTaskNumber: true },
        });

        return transaction.task.create({
          data: {
            boardId,
            issueNumber: board.nextTaskNumber - 1,
            creatorId: userId,
            ...dto,
            position,
            completedAt:
              targetColumnKind.kind === BoardColumnKind.DONE
                ? new Date()
                : null,
          },
          select: taskSelect,
        });
      },
      positionTransactionOptions,
    );

    await this.notifyTaskChanged(
      boardId,
      userId,
      created,
      creationChanges(created),
      creationDisplayChanges(created),
    );
    return created;
  }

  async findAll(boardId: number, userId: number) {
    await this.ensureMember(boardId, userId);

    return this.prismaService.task.findMany({
      where: { boardId },
      select: taskSelect,
      orderBy: [{ columnId: "asc" }, { position: "asc" }],
    });
  }

  async findOne(boardId: number, taskId: number, userId: number) {
    await this.ensureMember(boardId, userId);
    return this.findTask(boardId, taskId);
  }

  async update(
    boardId: number,
    taskId: number,
    userId: number,
    dto: UpdateTaskDto,
  ) {
    const membership = await this.getMembership(boardId, userId);
    const task = await this.findTask(boardId, taskId);
    this.assertCanManageTask(
      membership,
      task,
      userId,
      "Members cannot edit tasks created by others",
    );

    await this.ensureTaskRelations(boardId, dto, taskId);

    const updated = await this.prismaService.$transaction(
      async (transaction) => {
        await lockAdvisory(
          transaction,
          AdvisoryLockNamespace.taskPositions,
          boardId,
        );
        const current = await transaction.task.findFirst({
          where: { id: taskId, boardId },
          select: {
            id: true,
            columnId: true,
            position: true,
            completedAt: true,
            parentTaskId: true,
            deadline: true,
          },
        });
        if (!current) {
          throw new NotFoundException("Task not found");
        }

        const targetColumnId = dto.columnId ?? current.columnId;
        const parentTaskId =
          dto.parentTaskId !== undefined
            ? dto.parentTaskId
            : current.parentTaskId;
        await this.ensureDoneTransition(boardId, parentTaskId, targetColumnId);
        const targetColumnKind = await this.getColumnKind(
          targetColumnId,
          transaction,
        );
        await this.ensureColumnTransition(
          boardId,
          current.columnId,
          targetColumnId,
          transaction,
        );
        const changingColumn = targetColumnId !== current.columnId;
        const count = await transaction.task.count({
          where: { boardId, columnId: targetColumnId },
        });
        const requestedPosition = dto.position;
        const targetPosition = changingColumn
          ? Math.min(requestedPosition ?? count, count)
          : Math.min(requestedPosition ?? current.position, count - 1);
        const offset = count + current.id + 1_000_000;
        const temporaryPosition = -current.id;

        if (changingColumn || targetPosition !== current.position) {
          await transaction.task.update({
            where: { id: current.id },
            data: { position: temporaryPosition },
          });
        }

        if (changingColumn) {
          await transaction.task.updateMany({
            where: {
              boardId,
              columnId: current.columnId,
              position: { gt: current.position },
            },
            data: { position: { increment: offset } },
          });
          await transaction.task.updateMany({
            where: {
              boardId,
              columnId: current.columnId,
              position: { gt: current.position + offset },
            },
            data: { position: { decrement: offset + 1 } },
          });
          await transaction.task.updateMany({
            where: {
              boardId,
              columnId: targetColumnId,
              position: { gte: targetPosition },
            },
            data: { position: { increment: offset } },
          });
          await transaction.task.updateMany({
            where: {
              boardId,
              columnId: targetColumnId,
              position: { gte: targetPosition + offset },
            },
            data: { position: { decrement: offset - 1 } },
          });
        } else if (targetPosition < current.position) {
          await transaction.task.updateMany({
            where: {
              boardId,
              columnId: current.columnId,
              position: { gte: targetPosition, lt: current.position },
            },
            data: { position: { increment: offset } },
          });
          await transaction.task.updateMany({
            where: {
              boardId,
              columnId: current.columnId,
              position: {
                gte: targetPosition + offset,
                lt: current.position + offset,
              },
            },
            data: { position: { decrement: offset - 1 } },
          });
        } else if (targetPosition > current.position) {
          await transaction.task.updateMany({
            where: {
              boardId,
              columnId: current.columnId,
              position: { gt: current.position, lte: targetPosition },
            },
            data: { position: { increment: offset } },
          });
          await transaction.task.updateMany({
            where: {
              boardId,
              columnId: current.columnId,
              position: {
                gt: current.position + offset,
                lte: targetPosition + offset,
              },
            },
            data: { position: { decrement: offset + 1 } },
          });
        }

        return transaction.task.update({
          where: { id: current.id },
          data: {
            ...dto,
            columnId: targetColumnId,
            position: targetPosition,
            completedAt:
              targetColumnKind === BoardColumnKind.DONE
                ? (current.completedAt ?? new Date())
                : null,
            ...(dto.deadline !== undefined &&
            !sameJsonValue(current.deadline, dto.deadline)
              ? { deadlineSoonSentAt: null, overdueSentAt: null }
              : {}),
          },
          select: taskSelect,
        });
      },
      positionTransactionOptions,
    );

    await this.notifyTaskChanged(
      boardId,
      userId,
      updated,
      fieldChanges(task, updated),
      displayFieldChanges(task, updated),
    );
    return updated;
  }

  async delete(boardId: number, taskId: number): Promise<void> {
    await this.prismaService.$transaction(async (transaction) => {
      await lockAdvisory(
        transaction,
        AdvisoryLockNamespace.taskPositions,
        boardId,
      );
      const task = await transaction.task.findFirst({
        where: { id: taskId, boardId },
        select: { columnId: true, position: true },
      });
      if (!task) {
        throw new NotFoundException("Task not found");
      }

      await transaction.task.delete({ where: { id: taskId } });
      await transaction.task.updateMany({
        where: {
          boardId,
          columnId: task.columnId,
          position: { gt: task.position },
        },
        data: { position: { increment: task.position + 1_000_000 } },
      });
      await transaction.task.updateMany({
        where: {
          boardId,
          columnId: task.columnId,
          position: { gt: task.position + 1_000_000 },
        },
        data: { position: { decrement: task.position + 1_000_001 } },
      });
    }, positionTransactionOptions);
  }

  async assign(
    boardId: number,
    taskId: number,
    actorId: number,
    userId: number,
  ) {
    const membership = await this.getMembership(boardId, actorId);
    const task = await this.findTask(boardId, taskId);
    this.assertCanManageTask(
      membership,
      task,
      actorId,
      "Members cannot assign tasks created by others",
    );
    await this.ensureMember(boardId, userId);

    let assignment: { id: number; taskId: number; userId: number };
    try {
      assignment = await this.prismaService.taskAssignee.create({
        data: { taskId, userId },
        select: {
          id: true,
          taskId: true,
          userId: true,
        },
      });
    } catch (error) {
      if (this.isPrismaError(error, "P2002")) {
        throw new ConflictException("User is already assigned to this task");
      }
      throw error;
    }

    await this.notificationService.create(
      userId,
      NotificationType.TASK_CHANGED,
      {
        board_id: task.boardId,
        board_name: task.board.name,
        task_id: task.id,
        task_ref: `${task.board.code}-${task.issueNumber}`,
        task_title: task.title,
        changed_by: actorId,
        changes: {
          userId: [null, userId],
        },
      },
    );

    return assignment;
  }

  async unassign(
    boardId: number,
    taskId: number,
    assignmentId: number,
    userId: number,
  ): Promise<void> {
    const membership = await this.getMembership(boardId, userId);
    const assignment = await this.prismaService.taskAssignee.findFirst({
      where: { id: assignmentId, taskId, task: { boardId } },
      select: { id: true, task: { select: { creatorId: true } } },
    });

    if (!assignment) {
      throw new NotFoundException("Assignment not found");
    }

    this.assertCanManageTask(
      membership,
      assignment.task,
      userId,
      "Members cannot assign tasks created by others",
    );

    await this.prismaService.taskAssignee.delete({
      where: { id: assignment.id },
    });
  }

  private async findTask(boardId: number, taskId: number) {
    const task = await this.prismaService.task.findFirst({
      where: { id: taskId, boardId },
      select: taskSelect,
    });

    if (!task) {
      throw new NotFoundException("Task not found");
    }

    return task;
  }

  private async getMembership(boardId: number, userId: number) {
    const membership = await this.prismaService.boardMember.findUnique({
      where: { boardId_userId: { boardId, userId } },
      select: {
        role: true,
        board: {
          select: {
            allowEditOthers: true,
          },
        },
      },
    });

    if (!membership) {
      throw new NotFoundException("Board not found");
    }

    return membership;
  }

  private async ensureMember(boardId: number, userId: number) {
    await this.getMembership(boardId, userId);
  }

  private async ensureTaskRelations(
    boardId: number,
    dto: CreateTaskDto | UpdateTaskDto,
    currentTaskId?: number,
  ) {
    if (dto.columnId !== undefined) {
      const column = await this.prismaService.boardColumn.findFirst({
        where: { id: dto.columnId, boardId },
        select: { id: true },
      });
      if (!column) {
        throw new NotFoundException("Board column not found");
      }
    }

    if (dto.sprintId !== undefined && dto.sprintId !== null) {
      const sprint = await this.prismaService.sprint.findFirst({
        where: { id: dto.sprintId, boardId },
        select: { id: true },
      });
      if (!sprint) {
        throw new NotFoundException("Sprint not found");
      }
    }

    const parentTaskId = "parentTaskId" in dto ? dto.parentTaskId : undefined;

    if (parentTaskId !== undefined && parentTaskId !== null) {
      if (parentTaskId === currentTaskId) {
        throw new ConflictException("A task cannot be its own parent");
      }
      const parent = await this.prismaService.task.findFirst({
        where: { id: parentTaskId, boardId },
        select: { id: true },
      });
      if (!parent) {
        throw new NotFoundException("Parent task not found");
      }

      let ancestorId: number | null = parent.id;
      const visited = new Set<number>();
      while (ancestorId !== null) {
        if (ancestorId === currentTaskId) {
          throw new ConflictException("Task hierarchy cannot contain a cycle");
        }
        if (visited.has(ancestorId)) {
          throw new ConflictException("Task hierarchy cannot contain a cycle");
        }
        visited.add(ancestorId);
        const ancestor: { parentTaskId: number | null } | null =
          await this.prismaService.task.findUnique({
            where: { id: ancestorId },
            select: { parentTaskId: true },
          });
        ancestorId = ancestor?.parentTaskId ?? null;
      }
    }
  }

  private async ensureDoneTransition(
    boardId: number,
    parentTaskId: number | null,
    targetColumnId: number,
  ) {
    const targetColumn = await this.prismaService.boardColumn.findFirst({
      where: { id: targetColumnId, boardId },
      select: { kind: true },
    });

    if (targetColumn?.kind === BoardColumnKind.DONE && parentTaskId !== null) {
      throw new ConflictException(
        "A child task cannot be moved to the Done column",
      );
    }
  }

  private async getColumnKind(
    columnId: number,
    db: Prisma.TransactionClient = this.prismaService,
  ): Promise<BoardColumnKind> {
    const column = await db.boardColumn.findUnique({
      where: { id: columnId },
      select: { kind: true },
    });

    if (!column) {
      throw new NotFoundException("Board column not found");
    }

    return column.kind;
  }

  private async ensureColumnTransition(
    boardId: number,
    fromColumnId: number,
    toColumnId: number,
    db: Prisma.TransactionClient,
  ) {
    if (fromColumnId === toColumnId) {
      return;
    }
    const rules = await db.boardColumnTransition.count({ where: { boardId } });
    if (rules === 0) {
      return;
    }
    const allowed = await db.boardColumnTransition.findUnique({
      where: {
        boardId_fromColumnId_toColumnId: {
          boardId,
          fromColumnId,
          toColumnId,
        },
      },
      select: { id: true },
    });
    if (!allowed) {
      throw new ConflictException("This column transition is not allowed");
    }
  }

  private assertCanManageTask(
    membership: {
      role: BoardRole;
      board: { allowEditOthers: boolean };
    },
    task: { creatorId: number },
    userId: number,
    message: string,
  ) {
    if (membership.role === BoardRole.OWNER) {
      return;
    }

    if (membership.board.allowEditOthers || task.creatorId === userId) {
      return;
    }

    throw new ForbiddenException(message);
  }

  private async notifyTaskChanged(
    boardId: number,
    actorId: number,
    task: {
      id: number;
      issueNumber: number;
      boardId: number;
      board: { name: string | null; code: string };
      title: string | null;
    },
    changes: TaskChanges,
    displayChanges: TaskChanges = changes,
  ) {
    if (Object.keys(changes).length === 0) {
      return;
    }

    const members = await this.prismaService.boardMember.findMany({
      where: { boardId, userId: { not: actorId } },
      select: { userId: true },
    });

    await Promise.all(
      members.map((member) =>
        this.notificationService.create(
          member.userId,
          NotificationType.TASK_CHANGED,
          {
            board_id: task.boardId,
            board_name: task.board.name,
            task_id: task.id,
            task_ref: `${task.board.code}-${task.issueNumber}`,
            task_title: task.title,
            changed_by: actorId,
            changes,
            changes_display: displayChanges,
          },
        ),
      ),
    );
  }

  private isPrismaError(error: unknown, code: string): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === code
    );
  }
}

function creationChanges(task: {
  title: string | null;
  description: string | null;
  columnId: number;
  sprintId: number | null;
  parentTaskId: number | null;
  estimateMinutes: number | null;
  deadline: Date | null;
}): TaskChanges {
  const changes: TaskChanges = {};
  for (const field of CREATED_FIELDS) {
    const value = toJsonScalar(task[field]);
    if (value !== null) {
      changes[field] = [null, value];
    }
  }
  return changes;
}

function fieldChanges(
  before: {
    title: string | null;
    description: string | null;
    columnId: number;
    sprintId: number | null;
    parentTaskId: number | null;
    estimateMinutes: number | null;
    spentMinutes: number;
    deadline: Date | null;
    completedAt: Date | null;
  },
  after: {
    title: string | null;
    description: string | null;
    columnId: number;
    sprintId: number | null;
    parentTaskId: number | null;
    estimateMinutes: number | null;
    spentMinutes: number;
    deadline: Date | null;
    completedAt: Date | null;
  },
): TaskChanges {
  const changes: TaskChanges = {};
  for (const field of UPDATED_FIELDS) {
    if (!sameJsonValue(before[field], after[field])) {
      changes[field] = [
        toJsonScalar(before[field]),
        toJsonScalar(after[field]),
      ];
    }
  }
  return changes;
}

function creationDisplayChanges(task: {
  title: string | null;
  description: string | null;
  columnId: number;
  sprintId: number | null;
  parentTaskId: number | null;
  estimateMinutes: number | null;
  deadline: Date | null;
  column: { name: string | null };
  sprint: { name: string | null } | null;
  parentTask: { id: number; title: string | null } | null;
}): TaskChanges {
  const changes = creationChanges(task);
  if (changes.columnId) {
    changes.columnId = [null, task.column.name];
  }
  if (changes.sprintId) {
    changes.sprintId = [null, task.sprint?.name ?? null];
  }
  if (changes.parentTaskId) {
    changes.parentTaskId = [null, task.parentTask?.title ?? null];
  }
  return changes;
}

function displayFieldChanges(
  before: {
    column: { name: string | null };
    sprint: { name: string | null } | null;
    parentTask: { id: number; title: string | null } | null;
  },
  after: {
    column: { name: string | null };
    sprint: { name: string | null } | null;
    parentTask: { id: number; title: string | null } | null;
  },
): TaskChanges {
  const changes = fieldChanges(before as never, after as never);
  for (const field of ["columnId", "sprintId", "parentTaskId"] as const) {
    const value = changes[field];
    if (!value) {
      continue;
    }
    const names =
      field === "columnId"
        ? [before.column.name, after.column.name]
        : field === "sprintId"
          ? [before.sprint?.name ?? null, after.sprint?.name ?? null]
          : [before.parentTask?.title ?? null, after.parentTask?.title ?? null];
    changes[field] = [names[0] ?? null, names[1] ?? null];
  }
  return changes;
}
