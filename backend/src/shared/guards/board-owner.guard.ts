import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "src/database/prisma.service";

@Injectable()
export class BoardOwnerGuard implements CanActivate {
  constructor(private readonly prismaService: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      params: { boardId?: string };
      user?: { sub?: string };
    }>();
    const boardId = Number(request.params.boardId);
    const userId = Number(request.user?.sub);

    if (
      !Number.isSafeInteger(boardId) ||
      boardId < -2147483648 ||
      boardId > 2147483647 ||
      !Number.isSafeInteger(userId) ||
      userId < -2147483648 ||
      userId > 2147483647
    ) {
      throw new ForbiddenException("Invalid board or user");
    }

    const membership = await this.prismaService.boardMember.findUnique({
      where: {
        boardId_userId: { boardId, userId },
      },
      select: { role: true },
    });

    if (!membership) {
      throw new NotFoundException("Board not found");
    }

    if (membership.role !== "OWNER") {
      throw new ForbiddenException(
        "Only the board owner can perform this action",
      );
    }

    return true;
  }
}
