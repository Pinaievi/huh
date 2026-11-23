import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { GithubConfig } from "src/config";
import { PrismaService } from "src/database/prisma.service";
import { TokenCipher } from "src/shared/services/token-cipher.service";
import { CLAIM_MS } from "../constants/index.js";
import { CreateRepositoryDto } from "../dto/create-repository.dto.js";
import { parseGithubRepoUrl } from "../utils/index.js";
import { GithubClient, GithubRequestError } from "./github-client.service.js";

@Injectable()
export class RepositoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly github: GithubClient,
    private readonly cipher: TokenCipher,
    private readonly githubConfig: GithubConfig,
  ) {}

  async create(boardId: number, dto: CreateRepositoryDto) {
    const parsed = parseGithubRepoUrl(dto.url);
    const accessTokenEnc = this.cipher.encrypt(dto.accessToken);
    const remote = await this.readRepo(
      dto.accessToken,
      parsed.owner,
      parsed.name,
    );

    const existing = await this.prisma.gitRepository.findUnique({
      where: {
        boardId_githubRepoId: {
          boardId,
          githubRepoId: remote.id,
        },
      },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(
        "Repository is already connected to this board",
      );
    }

    const secret = randomBytes(32).toString("hex");
    const webhookSecretEnc = this.cipher.encrypt(secret);
    const webhookId = await this.createHook(dto.accessToken, remote, secret);

    try {
      return await this.prisma.gitRepository.create({
        data: {
          boardId,
          url: remote.url,
          owner: remote.owner,
          name: remote.name,
          githubRepoId: remote.id,
          defaultBranch: remote.defaultBranch,
          accessTokenEnc,
          webhookSecret: webhookSecretEnc,
          webhookId,
          syncedUntil: new Date(),
          nextSyncAt: new Date(Date.now() + CLAIM_MS),
          status: "ACTIVE",
        },
        select: {
          id: true,
          boardId: true,
          url: true,
          owner: true,
          name: true,
          githubRepoId: true,
          defaultBranch: true,
          webhookId: true,
          status: true,
          syncedUntil: true,
          nextSyncAt: true,
          syncAttempt: true,
          lastSyncError: true,
          lastSyncedAt: true,
          createdAt: true,
          updatedAt: true,
        },
      });
    } catch (error) {
      await this.github
        .deleteWebhook(dto.accessToken, remote.owner, remote.name, webhookId)
        .catch(() => undefined);

      if (this.isPrismaError(error, "P2002")) {
        throw new ConflictException(
          "Repository is already connected to this board",
        );
      }

      throw error;
    }
  }

  findAll(boardId: number) {
    return this.prisma.gitRepository.findMany({
      where: { boardId },
      select: {
        id: true,
        boardId: true,
        url: true,
        owner: true,
        name: true,
        githubRepoId: true,
        defaultBranch: true,
        webhookId: true,
        status: true,
        syncedUntil: true,
        nextSyncAt: true,
        syncAttempt: true,
        lastSyncError: true,
        lastSyncedAt: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async updateToken(
    boardId: number,
    repositoryId: number,
    accessToken: string,
  ) {
    const repo = await this.findOnBoard(boardId, repositoryId);
    const remote = await this.readRepo(accessToken, repo.owner, repo.name);
    if (remote.id !== repo.githubRepoId) {
      throw new BadRequestException(
        "Token does not grant access to this repository",
      );
    }

    return this.prisma.gitRepository.update({
      where: { id: repo.id },
      data: {
        accessTokenEnc: this.cipher.encrypt(accessToken),
        defaultBranch: remote.defaultBranch,
        status: "ACTIVE",
        syncAttempt: 0,
        lastSyncError: null,
        nextSyncAt: new Date(),
      },
      select: {
        id: true,
        boardId: true,
        url: true,
        owner: true,
        name: true,
        githubRepoId: true,
        defaultBranch: true,
        webhookId: true,
        status: true,
        syncedUntil: true,
        nextSyncAt: true,
        syncAttempt: true,
        lastSyncError: true,
        lastSyncedAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async delete(boardId: number, repositoryId: number): Promise<void> {
    const repo = await this.findOnBoard(boardId, repositoryId);
    if (repo.webhookId !== null) {
      try {
        const token = this.cipher.decrypt(repo.accessTokenEnc);
        await this.github.deleteWebhook(
          token,
          repo.owner,
          repo.name,
          repo.webhookId,
        );
      } catch (error) {
        if (
          error instanceof GithubRequestError &&
          (error.status === 0 || error.status >= 500)
        ) {
          throw new ServiceUnavailableException(
            "GitHub is unavailable, repository was not removed",
          );
        }
      }
    }

    await this.prisma.gitRepository.delete({ where: { id: repo.id } });
  }

  private async findOnBoard(boardId: number, repositoryId: number) {
    const repo = await this.prisma.gitRepository.findFirst({
      where: { id: repositoryId, boardId },
    });
    if (!repo) {
      throw new NotFoundException("Repository not found");
    }

    return repo;
  }

  private async readRepo(token: string, owner: string, name: string) {
    try {
      return await this.github.getRepo(token, owner, name);
    } catch (error) {
      throw this.toHttpError(error);
    }
  }

  private async createHook(
    token: string,
    remote: { owner: string; name: string },
    secret: string,
  ) {
    try {
      return await this.github.createWebhook(
        token,
        remote.owner,
        remote.name,
        this.webhookUrl(),
        secret,
      );
    } catch (error) {
      throw this.toHttpError(error);
    }
  }

  private webhookUrl(): string {
    try {
      return `${this.githubConfig.APP_PUBLIC_URL}/api/github/webhook`;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "APP_PUBLIC_URL is not set";
      throw new ServiceUnavailableException(message);
    }
  }

  private toHttpError(error: unknown): Error {
    if (!(error instanceof GithubRequestError)) {
      return error instanceof Error
        ? error
        : new InternalServerErrorException("GitHub request failed");
    }

    if (error.status === 404) {
      return new NotFoundException(
        "Repository not found or the token cannot access it",
      );
    }
    if (error.isAuth) {
      return new UnauthorizedException("Invalid GitHub token");
    }
    if (error.status === 0 || error.status >= 500) {
      return new ServiceUnavailableException("GitHub is unavailable");
    }

    if (error.errors.length > 0) {
      return new BadRequestException({
        statusCode: 400,
        message: error.message,
        error: "Bad Request",
        errors: error.errors,
      });
    }

    return new BadRequestException(error.message);
  }

  private isPrismaError(error: unknown, code: string): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === code
    );
  }
}
