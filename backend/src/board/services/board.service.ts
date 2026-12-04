import { Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { PrismaService } from "src/database/prisma.service";
import { DEFAULT_BOARD_COLUMNS } from "src/board-column/constants/default-columns";
import { CreateBoardDto } from "../dto/create-board.dto";
import { UpdateBoardDto } from "../dto/update-board.dto";

const boardSelect = {
  id: true,
  name: true,
  code: true,
  allowEditOthers: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.BoardSelect;

@Injectable()
export class BoardService {
  constructor(private readonly prismaService: PrismaService) {}

  async create(userId: number, dto: CreateBoardDto) {
    const base = (dto.name ?? "BRD")
      .toUpperCase()
      .replace(/[^A-Z]/g, "")
      .slice(0, 3)
      .padEnd(3, "X");

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code =
        attempt === 0
          ? base
          : `${base}-${randomBytes(2).toString("hex").toUpperCase()}`;
      try {
        return await this.prismaService.board.create({
          data: {
            ...dto,
            code,
            members: {
              create: {
                userId,
                role: "OWNER",
              },
            },
            columns: {
              create: DEFAULT_BOARD_COLUMNS,
            },
          },
          select: boardSelect,
        });
      } catch (error) {
        if (
          !(error instanceof Prisma.PrismaClientKnownRequestError) ||
          error.code !== "P2002"
        ) {
          throw error;
        }
      }
    }

    throw new Error("Could not allocate a unique board code");
  }

  async findAll(userId: number) {
    return this.prismaService.board.findMany({
      where: {
        members: {
          some: { userId },
        },
      },
      select: boardSelect,
      orderBy: { createdAt: "desc" },
    });
  }

  async findOne(boardId: number, userId: number) {
    const board = await this.prismaService.board.findFirst({
      where: {
        id: boardId,
        members: { some: { userId } },
      },
      select: boardSelect,
    });

    if (!board) {
      throw new NotFoundException("Board not found");
    }

    return board;
  }

  async update(boardId: number, dto: UpdateBoardDto) {
    try {
      return await this.prismaService.board.update({
        where: { id: boardId },
        data: dto,
        select: boardSelect,
      });
    } catch (error) {
      if (this.isPrismaError(error, "P2025")) {
        throw new NotFoundException("Board not found");
      }

      throw error;
    }
  }

  async delete(boardId: number): Promise<void> {
    try {
      await this.prismaService.board.delete({ where: { id: boardId } });
    } catch (error) {
      if (this.isPrismaError(error, "P2025")) {
        throw new NotFoundException("Board not found");
      }

      throw error;
    }
  }

  private isPrismaError(error: unknown, code: string): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === code
    );
  }
}
