import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { createHmac, timingSafeEqual } from "node:crypto";
import { PrismaService } from "src/database/prisma.service";
import { TokenCipher } from "src/shared/services/token-cipher.service";
import {
  isTruncated,
  readPushCommits,
  readRepositoryId,
} from "../utils/index.js";
import { CommitIngestService } from "./commit-ingest.service.js";

@Injectable()
export class GithubWebhookService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: TokenCipher,
    private readonly ingest: CommitIngestService,
  ) {}

  async handle(
    rawBody: Buffer | undefined,
    signature: string | undefined,
    event: string | undefined,
  ): Promise<void> {
    if (!rawBody) {
      throw new BadRequestException("Missing request body");
    }

    let payload: unknown;
    try {
      payload = JSON.parse(rawBody.toString("utf8")) as unknown;
    } catch {
      throw new BadRequestException("Invalid JSON");
    }

    const githubRepoId = readRepositoryId(payload);
    if (githubRepoId === null) {
      throw new BadRequestException("Missing repository id");
    }

    const repositories = await this.prisma.gitRepository.findMany({
      where: { githubRepoId },
    });
    if (repositories.length === 0) {
      throw new NotFoundException("Repository not found");
    }

    const repository = repositories.find((candidate) => {
      try {
        return this.signatureMatches(
          rawBody,
          signature,
          this.cipher.decrypt(candidate.webhookSecret),
        );
      } catch {
        return false;
      }
    });
    if (!repository) {
      throw new UnauthorizedException("Invalid webhook signature");
    }

    await this.prisma.gitRepository.update({
      where: { id: repository.id },
      data: {
        lastWebhookAt: new Date(),
        syncIntervalMs: 60_000,
        nextSyncAt: new Date(),
        branchesEtag: null,
        commitEtags: {},
      },
    });

    if (event !== "push") {
      return;
    }

    const commits = readPushCommits(payload);
    const truncated = isTruncated(payload);
    const maxCommittedAtByRepository = await Promise.all(
      repositories.map(async (candidate) => ({
        repository: candidate,
        maxCommittedAt: await this.ingest.ingest(
          candidate.boardId,
          candidate.id,
          commits,
        ),
      })),
    );

    if (truncated) {
      await Promise.all(
        repositories.map((candidate) =>
          this.prisma.gitRepository.update({
            where: { id: candidate.id },
            data: { nextSyncAt: new Date(), syncIntervalMs: 60_000 },
          }),
        ),
      );
    }

    if (!truncated) {
      await Promise.all(
        maxCommittedAtByRepository
          .filter(({ maxCommittedAt }) => maxCommittedAt !== null)
          .map(({ repository: candidate, maxCommittedAt }) =>
            this.prisma.gitRepository.updateMany({
              where: {
                id: candidate.id,
                syncedUntil: { lt: maxCommittedAt! },
              },
              data: { syncedUntil: maxCommittedAt! },
            }),
          ),
      );
    }
  }

  private signatureMatches(
    rawBody: Buffer,
    signature: string | undefined,
    secret: string,
  ): boolean {
    if (!signature) {
      return false;
    }

    const digest = createHmac("sha256", secret).update(rawBody).digest("hex");
    const expected = Buffer.from(`sha256=${digest}`);
    const actual = Buffer.from(signature);
    if (expected.length !== actual.length) {
      return false;
    }

    return timingSafeEqual(expected, actual);
  }
}
