import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { GitRepository } from "@prisma/client";
import { PrismaService } from "src/database/prisma.service";
import { TokenCipher } from "src/shared/services/token-cipher.service";
import {
  CLAIM_MS,
  MAX_BACKOFF_MS,
  MAX_SYNC_INTERVAL_MS,
  OVERLAP_MS,
  WEBHOOK_GRACE_MS,
} from "../constants/index.js";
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
      const branchResponse = await this.github.listBranches(
        token,
        repo.owner,
        repo.name,
        repo.branchesEtag,
      );
      const previousHeads = asStringMap(repo.branchHeads);
      const branches = branchResponse.notModified
        ? Object.entries(previousHeads).map(([name, sha]) => ({ name, sha }))
        : branchResponse.branches;
      const commitEtags = asStringMap(repo.commitEtags);
      const nextCommitEtags = { ...commitEtags };

      let maxCommittedAt: Date | null = null;
      let complete = true;
      let receivedCommits = false;
      const nextHeads: Record<string, string> = {};
      for (const branch of branches) {
        if (branch.sha) {
          nextHeads[branch.name] = branch.sha;
        }
        if (
          branch.sha &&
          previousHeads[branch.name] &&
          previousHeads[branch.name] === branch.sha
        ) {
          continue;
        }
        const page = await this.github.listCommitsSince(
          token,
          repo.owner,
          repo.name,
          branch.name,
          since,
          commitEtags[branch.name],
        );
        if (page.etag) {
          nextCommitEtags[branch.name] = page.etag;
        }
        const ingested = await this.ingest.ingest(
          repo.boardId,
          repo.id,
          page.commits,
        );
        receivedCommits ||= page.commits.length > 0;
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
          syncIntervalMs: receivedCommits
            ? CLAIM_MS
            : Math.min(
                MAX_SYNC_INTERVAL_MS,
                Math.max(CLAIM_MS, repo.syncIntervalMs * 2),
              ),
          nextSyncAt: new Date(
            Date.now() +
              (complete
                ? this.nextDelay(
                    repo.lastWebhookAt,
                    receivedCommits,
                    repo.syncIntervalMs,
                  )
                : CLAIM_MS),
          ),
          branchHeads: nextHeads,
          branchesEtag: branchResponse.etag ?? repo.branchesEtag,
          commitEtags: nextCommitEtags,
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

  private nextDelay(
    lastWebhookAt: Date | null,
    receivedCommits: boolean,
    currentIntervalMs: number,
  ): number {
    if (receivedCommits) {
      return CLAIM_MS;
    }
    const adaptive = Math.min(
      MAX_SYNC_INTERVAL_MS,
      Math.max(CLAIM_MS, currentIntervalMs * 2),
    );
    return lastWebhookAt &&
      Date.now() - lastWebhookAt.getTime() < WEBHOOK_GRACE_MS
      ? MAX_SYNC_INTERVAL_MS
      : adaptive;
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

function asStringMap(value: unknown): Record<string, string> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value).filter(
      ([key, item]) => key.length > 0 && typeof item === "string",
    ),
  );
}
