import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";
import { PrismaService } from "../../database/prisma.service.js";

const LINK_TOKEN_TTL_MS = 60 * 60 * 1000;

@Injectable()
export class TelegramLinkService {
  constructor(private readonly prisma: PrismaService) {}

  async createToken(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });

    if (!user) {
      throw new NotFoundException("User not found");
    }

    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + LINK_TOKEN_TTL_MS);

    await this.prisma.telegramLinkToken.create({
      data: {
        userId,
        tokenHash: this.hash(token),
        expiresAt,
      },
    });

    return { code: token, expiresAt };
  }

  async confirmToken(code: string, chatId: string) {
    const tokenHash = this.hash(code);
    const now = new Date();

    return this.prisma.$transaction(async (transaction) => {
      const linkToken = await transaction.telegramLinkToken.findFirst({
        where: {
          tokenHash,
          usedAt: null,
          expiresAt: { gt: now },
        },
        select: { id: true, userId: true },
      });

      if (!linkToken) {
        throw new UnauthorizedException(
          "Telegram link code is invalid or expired",
        );
      }

      const consumed = await transaction.telegramLinkToken.updateMany({
        where: {
          id: linkToken.id,
          usedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });

      if (consumed.count !== 1) {
        throw new UnauthorizedException(
          "Telegram link code is invalid or expired",
        );
      }

      await transaction.user.update({
        where: { id: linkToken.userId },
        data: { telegramChatId: chatId },
      });

      return { userId: linkToken.userId };
    });
  }

  async status(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { telegramChatId: true },
    });

    if (!user) {
      throw new NotFoundException("User not found");
    }

    return {
      connected: Boolean(user.telegramChatId),
      telegramChatId: user.telegramChatId,
    };
  }

  async unlink(userId: number) {
    const result = await this.prisma.user.updateMany({
      where: { id: userId },
      data: { telegramChatId: null },
    });

    if (result.count !== 1) {
      throw new NotFoundException("User not found");
    }

    return { connected: false, telegramChatId: null };
  }

  private hash(value: string): string {
    return createHash("sha256").update(value).digest("hex");
  }
}
