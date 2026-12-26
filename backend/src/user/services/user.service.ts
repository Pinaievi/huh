import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { BoardRole, Prisma } from "@prisma/client";
import { PrismaService } from "src/database/prisma.service";
import { UpdateUserDto } from "../dto/update-user.dto";

const userSelect = {
  id: true,
  username: true,
  email: true,
  notificationChannel: true,
  telegramChatId: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class UserService {
  constructor(private readonly prismaService: PrismaService) {}

  async find(userId: number) {
    const user = await this.prismaService.user.findUnique({
      where: { id: userId },
      select: userSelect,
    });

    if (!user) {
      throw new NotFoundException("User not found");
    }

    return user;
  }

  async update(userId: number, dto: UpdateUserDto) {
    try {
      return await this.prismaService.user.update({
        where: { id: userId },
        data: {
          username: dto.username,
          notificationChannel: dto.notificationChannel,
          email: dto.email?.toLowerCase(),
        },
        select: userSelect,
      });
    } catch (error) {
      if (this.isPrismaError(error, "P2025")) {
        throw new NotFoundException("User not found");
      }

      if (this.isPrismaError(error, "P2002")) {
        throw new ConflictException("A user with this email already exists");
      }

      throw error;
    }
  }

  async delete(userId: number): Promise<void> {
    await this.prismaService.$transaction(async (transaction) => {
      const user = await transaction.user.findUnique({
        where: { id: userId },
        select: { id: true },
      });

      if (!user) {
        throw new NotFoundException("User not found");
      }

      const boards = await transaction.board.findMany({
        where: {
          OR: [
            { members: { some: { userId } } },
            { tasks: { some: { creatorId: userId } } },
          ],
        },
        select: { id: true },
      });

      for (const board of boards) {
        await this.keepBoardOwned(transaction, board.id, userId);
      }

      await transaction.user.delete({
        where: { id: userId },
      });
    });
  }

  private async keepBoardOwned(
    transaction: Prisma.TransactionClient,
    boardId: number,
    userId: number,
  ): Promise<void> {
    const members = await transaction.boardMember.findMany({
      where: { boardId, userId: { not: userId } },
      orderBy: { createdAt: "asc" },
      select: { id: true, userId: true, role: true },
    });
    const successor =
      members.find((member) => member.role === BoardRole.OWNER) ?? members[0];

    if (!successor) {
      await transaction.board.delete({ where: { id: boardId } });
      return;
    }

    if (successor.role !== BoardRole.OWNER) {
      await transaction.boardMember.update({
        where: { id: successor.id },
        data: { role: BoardRole.OWNER },
      });
    }

    await transaction.task.updateMany({
      where: { boardId, creatorId: userId },
      data: { creatorId: successor.userId },
    });
  }

  private isPrismaError(error: unknown, code: string): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === code
    );
  }
}
