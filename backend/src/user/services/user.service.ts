import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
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
        data: dto,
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

      await transaction.task.deleteMany({
        where: { creatorId: userId },
      });
      await transaction.user.delete({
        where: { id: userId },
      });
    });
  }

  private isPrismaError(error: unknown, code: string): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === code
    );
  }
}
