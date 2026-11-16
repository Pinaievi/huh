import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "src/database/prisma.service";
import { CreateMembershipDto } from "../dto/create-membership.dto";
import { UpdateMembershipDto } from "../dto/update-membership.dto";

const membershipSelect = {
  id: true,
  boardId: true,
  userId: true,
  role: true,
  createdAt: true,
  updatedAt: true,
  user: {
    select: {
      id: true,
      username: true,
      email: true,
    },
  },
} satisfies Prisma.BoardMemberSelect;

@Injectable()
export class MembershipService {
  constructor(private readonly prismaService: PrismaService) {}

  async create(boardId: number, dto: CreateMembershipDto) {
    let userId = dto.userId;
    if (dto.email !== undefined) {
      userId = (
        await this.prismaService.user.findUnique({
          where: { email: dto.email },
          select: { id: true },
        })
      )?.id;
    }

    if (userId === undefined) {
      throw new NotFoundException("User not found");
    }

    try {
      return await this.prismaService.boardMember.create({
        data: {
          boardId,
          userId,
          role: "MEMBER",
        },
        select: membershipSelect,
      });
    } catch (error) {
      if (this.isPrismaError(error, "P2002")) {
        throw new ConflictException("User is already a board member");
      }
      if (this.isPrismaError(error, "P2003")) {
        throw new NotFoundException("Board or user not found");
      }
      throw error;
    }
  }

  async findAll(boardId: number, userId: number) {
    await this.ensureMember(boardId, userId);

    return this.prismaService.boardMember.findMany({
      where: { boardId },
      select: membershipSelect,
      orderBy: { createdAt: "asc" },
    });
  }

  async findOne(boardId: number, memberId: number, userId?: number) {
    if (userId !== undefined) {
      await this.ensureMember(boardId, userId);
    }

    const membership = await this.prismaService.boardMember.findFirst({
      where: { id: memberId, boardId },
      select: membershipSelect,
    });

    if (!membership) {
      throw new NotFoundException("Membership not found");
    }

    return membership;
  }

  async update(boardId: number, memberId: number, dto: UpdateMembershipDto) {
    const membership = await this.findOne(boardId, memberId);

    if (membership.role === "OWNER" && dto.role !== "OWNER") {
      throw new ForbiddenException("The board must have an owner");
    }

    try {
      return await this.prismaService.$transaction(async (transaction) => {
        if (dto.role === "OWNER" && membership.role !== "OWNER") {
          await transaction.boardMember.updateMany({
            where: { boardId, role: "OWNER" },
            data: { role: "MEMBER" },
          });
        }

        return transaction.boardMember.update({
          where: { id: membership.id },
          data: { role: dto.role },
          select: membershipSelect,
        });
      });
    } catch (error) {
      if (this.isPrismaError(error, "P2025")) {
        throw new NotFoundException("Membership not found");
      }
      throw error;
    }
  }

  async delete(boardId: number, memberId: number, userId: number) {
    await this.ensureMember(boardId, userId);
    const membership = await this.findOne(boardId, memberId);
    const isOwner = await this.prismaService.boardMember.findFirst({
      where: { boardId, userId, role: "OWNER" },
      select: { id: true },
    });

    if (!isOwner && membership.userId !== userId) {
      throw new ForbiddenException(
        "You can only remove yourself from this board",
      );
    }

    if (membership.role === "OWNER") {
      throw new ForbiddenException(
        "The board owner cannot leave without transferring ownership",
      );
    }

    await this.prismaService.boardMember.delete({
      where: { id: membership.id },
    });
  }

  private isPrismaError(error: unknown, code: string): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === code
    );
  }

  private async ensureMember(boardId: number, userId: number): Promise<void> {
    const membership = await this.prismaService.boardMember.findUnique({
      where: {
        boardId_userId: { boardId, userId },
      },
      select: { id: true },
    });

    if (!membership) {
      throw new NotFoundException("Board not found");
    }
  }
}
