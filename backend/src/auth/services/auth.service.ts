import { createHash, randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { LoginDto } from "../dto/login.dto";
import { RegisterDto } from "../dto/register.dto";
import * as bcrypt from "bcrypt";
import * as jose from "jose";
import { ConfigService } from "@nestjs/config";
import { PasswordChangeDto } from "../dto/password-change.dto";
import { PrismaService } from "src/database/prisma.service";

@Injectable()
export class AuthService {
  private readonly jwtSecret: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly prismaService: PrismaService,
  ) {
    this.jwtSecret = this.configService.getOrThrow<string>("JWT_SECRET");
  }

  async register(dto: RegisterDto) {
    const passwordHash = await bcrypt.hash(dto.password, 10);

    try {
      const user = await this.prismaService.user.create({
        data: {
          username: dto.username,
          email: dto.email.toLowerCase(),
          passwordHash,
        },
        select: {
          id: true,
          username: true,
          email: true,
          createdAt: true,
        },
      });

      return user;
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === "P2002"
      ) {
        throw new ConflictException("A user with this email already exists");
      }

      throw error;
    }
  }

  async login(dto: LoginDto) {
    const user = await this.prismaService.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (!user?.passwordHash) {
      throw new UnauthorizedException("Invalid credentials");
    }

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException("Invalid credentials");
    }

    const secret = new TextEncoder().encode(this.jwtSecret);

    const token = await new jose.SignJWT({
      sub: user.id.toString(),
      type: "access",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("1h")
      .sign(secret);

    const refreshToken = await new jose.SignJWT({
      sub: user.id.toString(),
      type: "refresh",
      jti: randomUUID(),
    })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("7d")
      .sign(secret);

    await this.storeRefreshToken(user.id, refreshToken);

    return { tokens: { token, refreshToken } };
  }

  async changePassword(dto: PasswordChangeDto, userId: number): Promise<void> {
    const user = await this.prismaService.user.findUnique({
      where: { id: userId },
    });

    if (!user?.passwordHash) {
      throw new BadRequestException("User password is not configured");
    }

    const isCurrentPasswordValid = await bcrypt.compare(
      dto.oldPassword,
      user.passwordHash,
    );

    if (!isCurrentPasswordValid) {
      throw new UnauthorizedException("Old password is wrong");
    }

    const isSameAsCurrent = await bcrypt.compare(
      dto.newPassword,
      user.passwordHash,
    );

    if (isSameAsCurrent) {
      throw new BadRequestException(
        "The old and new passwords cannot be the same",
      );
    }

    const newHashedPassword = await bcrypt.hash(dto.newPassword, 10);

    await this.prismaService.$transaction([
      this.prismaService.user.update({
        where: { id: user.id },
        data: { passwordHash: newHashedPassword },
      }),
      this.prismaService.refreshToken.deleteMany({
        where: { userId: user.id },
      }),
    ]);
  }

  async logout(token?: string): Promise<void> {
    if (!token) {
      return;
    }

    await this.prismaService.refreshToken.deleteMany({
      where: { tokenHash: this.hashRefreshToken(token) },
    });
  }

  async refreshToken(token?: string) {
    if (!token) {
      throw new UnauthorizedException();
    }

    const secret = new TextEncoder().encode(this.jwtSecret);

    let payload: jose.JWTPayload;
    try {
      ({ payload } = await jose.jwtVerify(token, secret));
    } catch {
      throw new UnauthorizedException();
    }

    if (payload.type !== "refresh" || !payload.sub) {
      throw new UnauthorizedException();
    }

    const tokenHash = this.hashRefreshToken(token);
    const storedRefreshToken = await this.prismaService.refreshToken.findUnique(
      {
        where: { tokenHash },
      },
    );

    if (
      !storedRefreshToken?.expiresAt ||
      storedRefreshToken.expiresAt <= new Date() ||
      storedRefreshToken.userId !== Number(payload.sub)
    ) {
      throw new UnauthorizedException();
    }

    const user = await this.prismaService.user.findUnique({
      where: { id: storedRefreshToken.userId },
      select: { id: true },
    });

    if (!user) {
      throw new UnauthorizedException();
    }

    const deleted = await this.prismaService.refreshToken.deleteMany({
      where: { id: storedRefreshToken.id, tokenHash },
    });

    if (deleted.count !== 1) {
      throw new UnauthorizedException();
    }

    const newToken = await new jose.SignJWT({
      sub: user.id.toString(),
      type: "access",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("1h")
      .sign(secret);

    const refreshToken = await new jose.SignJWT({
      sub: user.id.toString(),
      type: "refresh",
      jti: randomUUID(),
    })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("7d")
      .sign(secret);

    await this.storeRefreshToken(user.id, refreshToken);

    return {
      tokens: {
        token: newToken,
        refreshToken,
      },
    };
  }

  private hashRefreshToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }

  private async storeRefreshToken(
    userId: number,
    token: string,
  ): Promise<void> {
    const tokenHash = this.hashRefreshToken(token);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await this.prismaService.refreshToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt,
      },
    });
  }
}
