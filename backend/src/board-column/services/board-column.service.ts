import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { BoardColumnKind, Prisma } from "@prisma/client";
import { PrismaService } from "src/database/prisma.service";
import {
  AdvisoryLockNamespace,
  lockAdvisory,
} from "src/shared/utils/advisory-lock";
import { CreateBoardColumnDto } from "../dto/create-board-column.dto";
import { UpdateBoardColumnDto } from "../dto/update-board-column.dto";

const columnSelect = {
  id: true,
  boardId: true,
  name: true,
  kind: true,
  position: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.BoardColumnSelect;

@Injectable()
export class BoardColumnService {
  constructor(private readonly prismaService: PrismaService) {}

  async create(boardId: number, dto: CreateBoardColumnDto) {
    return this.prismaService.$transaction(async (transaction) => {
      await lockAdvisory(
        transaction,
        AdvisoryLockNamespace.columnPositions,
        boardId,
      );
      const count = await transaction.boardColumn.count({ where: { boardId } });
      const position = Math.min(dto.position ?? count, count);
      const offset = count + 1_000_000;

      if (position < count) {
        await transaction.boardColumn.updateMany({
          where: { boardId, position: { gte: position } },
          data: { position: { increment: offset } },
        });
        await transaction.boardColumn.updateMany({
          where: { boardId, position: { gte: position + offset } },
          data: { position: { decrement: offset - 1 } },
        });
      }

      return transaction.boardColumn.create({
        data: {
          boardId,
          name: dto.name,
          position,
        },
        select: columnSelect,
      });
    });
  }

  findAll(boardId: number) {
    return this.prismaService.boardColumn.findMany({
      where: { boardId },
      select: columnSelect,
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    });
  }

  async findOne(boardId: number, columnId: number) {
    const column = await this.prismaService.boardColumn.findFirst({
      where: { id: columnId, boardId },
      select: columnSelect,
    });

    if (!column) {
      throw new NotFoundException("Board column not found");
    }

    return column;
  }

  async update(boardId: number, columnId: number, dto: UpdateBoardColumnDto) {
    const column = await this.findOne(boardId, columnId);

    return this.prismaService.$transaction(async (transaction) => {
      const position = dto.position;
      if (position === undefined || position === column.position) {
        return transaction.boardColumn.update({
          where: { id: columnId },
          data: dto,
          select: columnSelect,
        });
      }

      const count = await transaction.boardColumn.count({ where: { boardId } });
      const targetPosition = Math.min(position, count - 1);
      const offset = count + columnId + 1_000_000;
      const temporaryPosition = -column.id;

      await transaction.boardColumn.update({
        where: { id: columnId },
        data: { position: temporaryPosition },
      });

      if (targetPosition < column.position) {
        await transaction.boardColumn.updateMany({
          where: {
            boardId,
            position: { gte: targetPosition, lt: column.position },
          },
          data: { position: { increment: offset } },
        });
        await transaction.boardColumn.updateMany({
          where: {
            boardId,
            position: {
              gte: targetPosition + offset,
              lt: column.position + offset,
            },
          },
          data: { position: { decrement: offset - 1 } },
        });
      } else {
        await transaction.boardColumn.updateMany({
          where: {
            boardId,
            position: { gt: column.position, lte: targetPosition },
          },
          data: { position: { increment: offset } },
        });
        await transaction.boardColumn.updateMany({
          where: {
            boardId,
            position: {
              gt: column.position + offset,
              lte: targetPosition + offset,
            },
          },
          data: { position: { decrement: offset + 1 } },
        });
      }

      return transaction.boardColumn.update({
        where: { id: columnId },
        data: { ...dto, position: targetPosition },
        select: columnSelect,
      });
    });
  }

  async delete(boardId: number, columnId: number): Promise<void> {
    const column = await this.findOne(boardId, columnId);

    if (column.kind !== BoardColumnKind.CUSTOM) {
      throw new ConflictException("Default board columns cannot be deleted");
    }

    try {
      await this.prismaService.$transaction(async (transaction) => {
        await transaction.boardColumn.delete({ where: { id: columnId } });
        await transaction.boardColumn.updateMany({
          where: { boardId, position: { gt: column.position } },
          data: { position: { increment: column.position + 1_000_000 } },
        });
        await transaction.boardColumn.updateMany({
          where: {
            boardId,
            position: { gt: column.position + 1_000_000 },
          },
          data: { position: { decrement: column.position + 1_000_001 } },
        });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2003") {
          throw new ConflictException(
            "The board column cannot be deleted while it contains tasks",
          );
        }
      }

      throw error;
    }
  }
}
