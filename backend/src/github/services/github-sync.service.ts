import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { GitRepository } from "@prisma/client";
import { PrismaService } from "src/database/prisma.service.js";
import { TokenCipher } from "src/shared/services/token-cipher.service.js";
import { CLAIM_MS, MAX_BACKOFF_MS, OVERLAP_MS } from "../constants/index.js";
import { CommitIngestService } from "./commit-ingest.service.js";
import { GithubClient, GithubRequestError } from "./github-client.service.js";

@Injectable()
export class GithubSyncService {
  private readonly logger = new Logger(GithubSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly github: GithubClient,
    private readonly cipher: TokenCipher,
    private readonly ingest: CommitIngestService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async tick(): Promise<void> {
    const due = await this.prisma.gitRepository.findMany({
      where: { status: "ACTIVE", nextSyncAt: { lte: new Date() } },
      select: { id: true },
      orderBy: { nextSyncAt: "asc" },
      take: 20,
    });

    for (const repo of due) {
      try {
        await this.syncOne(repo.id);
      } catch (error) {
        const trace = error instanceof Error ? error.stack : String(error);
        this.logger.error(`Sync failed for repository ${repo.id}`, trace);
      }
    }
  }

  private async syncOne(id: number): Promise<void> {
    const now = new Date();
    const claimed = await this.prisma.gitRepository.updateMany({
      where: { id, status: "ACTIVE", nextSyncAt: { lte: now } },
      data: { nextSyncAt: new Date(now.getTime() + CLAIM_MS) },
    });
    if (claimed.count !== 1) {
      return;
    }

    const repo = await this.prisma.gitRepository.findUnique({ where: { id } });
    if (!repo || repo.status !== "ACTIVE") {
      return;
    }

    try {
      const token = this.cipher.decrypt(repo.accessTokenEnc);
      const since = new Date(repo.syncedUntil.getTime() - OVERLAP_MS);
      const branches = await this.github.listBranches(
        token,
        repo.owner,
        repo.name,
      );

      let maxCommittedAt: Date | null = null;
      let complete = true;
      for (const branch of branches) {
        const page = await this.github.listCommitsSince(
          token,
          repo.owner,
          repo.name,
          branch,
          since,
        );
        const ingested = await this.ingest.ingest(
          repo.boardId,
          repo.id,
          page.commits,
        );
        if (
          ingested &&
          (maxCommittedAt === null || ingested > maxCommittedAt)
        ) {
          maxCommittedAt = ingested;
        }
        if (!page.complete) {
          complete = false;
        }
      }

      await this.prisma.gitRepository.update({
        where: { id: repo.id },
        data: {
          syncAttempt: 0,
          lastSyncError: null,
          lastSyncedAt: new Date(),
          nextSyncAt: complete
            ? new Date(Date.now() + CLAIM_MS)
            : new Date(Date.now() + 60_000),
        },
      });
      if (complete && maxCommittedAt) {
        await this.prisma.gitRepository.updateMany({
          where: { id: repo.id, syncedUntil: { lt: maxCommittedAt } },
          data: { syncedUntil: maxCommittedAt },
        });
      }
    } catch (error) {
      await this.recordFailure(repo, error);
    }
  }

  private async recordFailure(
    repo: GitRepository,
    error: unknown,
  ): Promise<void> {
    const message = (
      error instanceof Error ? error.message : "GitHub sync failed"
    ).slice(0, 500);

    if (error instanceof GithubRequestError && error.isAuth) {
      await this.prisma.gitRepository.update({
        where: { id: repo.id },
        data: { status: "ERROR", lastSyncError: message },
      });
      return;
    }

    if (error instanceof GithubRequestError && error.rateLimitReset) {
      const reset =
        error.rateLimitReset.getTime() > Date.now()
          ? error.rateLimitReset
          : new Date(Date.now() + 60_000);
      await this.prisma.gitRepository.update({
        where: { id: repo.id },
        data: { lastSyncError: message, nextSyncAt: reset },
      });
      return;
    }

    const attempt = repo.syncAttempt + 1;
    const delayMs = Math.min(
      MAX_BACKOFF_MS,
      60_000 * 2 ** Math.min(attempt, 16),
    );
    await this.prisma.gitRepository.update({
      where: { id: repo.id },
      data: {
        syncAttempt: attempt,
        lastSyncError: message,
        nextSyncAt: new Date(Date.now() + delayMs),
      },
    });
  }
}
