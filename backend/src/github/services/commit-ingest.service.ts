import { Injectable } from "@nestjs/common";
import { PrismaService } from "src/database/prisma.service";
import { IncomingCommit } from "../types/index.js";
import { extractTaskReferences } from "../utils/index.js";

@Injectable()
export class CommitIngestService {
  constructor(private readonly prisma: PrismaService) {}

  async ingest(
    boardId: number,
    repositoryId: number,
    commits: IncomingCommit[],
  ): Promise<Date | null> {
    const usable = commits.filter((commit) => commit.sha.length > 0);
    if (usable.length === 0) {
      return null;
    }

    const members = await this.prisma.boardMember.findMany({
      where: { boardId },
      select: { userId: true, user: { select: { email: true } } },
    });
    const board = await this.prisma.board.findUniqueOrThrow({
      where: { id: boardId },
      select: { code: true },
    });
    const userIdByEmail = new Map(
      members.map((member) => [member.user.email.toLowerCase(), member.userId]),
    );

    const mentionedIssueNumbers = [
      ...new Set(
        usable.flatMap((commit) =>
          extractTaskReferences(commit.message, board.code),
        ),
      ),
    ];
    const tasks =
      mentionedIssueNumbers.length === 0
        ? []
        : await this.prisma.task.findMany({
            where: {
              boardId,
              issueNumber: { in: mentionedIssueNumbers },
            },
            select: { id: true, issueNumber: true },
          });
    const taskIdByIssueNumber = new Map(
      tasks.map((task) => [task.issueNumber, task.id]),
    );

    let maxCommittedAt: Date | null = null;
    for (const commit of usable) {
      const message =
        commit.message?.replaceAll(String.fromCharCode(0), "") ?? null;
      const authorUserId = commit.authorEmail
        ? (userIdByEmail.get(commit.authorEmail.toLowerCase()) ?? null)
        : null;
      const saved = await this.prisma.gitCommit.upsert({
        where: {
          repositoryId_sha: { repositoryId, sha: commit.sha },
        },
        create: {
          repositoryId,
          sha: commit.sha,
          message,
          authorName: commit.authorName,
          authorUserId,
          committedAt: commit.committedAt,
        },
        update: {
          message,
          authorName: commit.authorName,
          ...(authorUserId !== null ? { authorUserId } : {}),
          ...(commit.committedAt ? { committedAt: commit.committedAt } : {}),
        },
        select: { id: true },
      });

      const taskIdsForCommit = new Set([
        ...extractTaskReferences(message, board.code)
          .map((issueNumber) => taskIdByIssueNumber.get(issueNumber))
          .filter((taskId): taskId is number => taskId !== undefined),
      ]);
      for (const taskId of taskIdsForCommit) {
        await this.prisma.taskCommit.upsert({
          where: { commitId_taskId: { commitId: saved.id, taskId } },
          create: { commitId: saved.id, taskId },
          update: {},
        });
      }

      if (
        commit.committedAt &&
        (maxCommittedAt === null || commit.committedAt > maxCommittedAt)
      ) {
        maxCommittedAt = commit.committedAt;
      }
    }

    return maxCommittedAt;
  }
}
