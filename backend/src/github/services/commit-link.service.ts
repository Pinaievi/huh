import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "src/database/prisma.service";

@Injectable()
export class CommitLinkService {
  constructor(private readonly prisma: PrismaService) {}

  async listForTask(boardId: number, taskId: number) {
    const task = await this.prisma.task.findFirst({
      where: { id: taskId, boardId },
      select: { id: true },
    });
    if (!task) {
      throw new NotFoundException("Task not found");
    }

    return this.prisma.gitCommit.findMany({
      where: { links: { some: { taskId } } },
      select: {
        id: true,
        repositoryId: true,
        sha: true,
        message: true,
        authorName: true,
        authorUserId: true,
        committedAt: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: [{ committedAt: "desc" }, { id: "desc" }],
    });
  }

  async listForRepository(
    boardId: number,
    repositoryId: number,
    unlinked: boolean,
    limit: number,
    offset: number,
  ) {
    const repository = await this.prisma.gitRepository.findFirst({
      where: { id: repositoryId, boardId },
      select: { id: true },
    });
    if (!repository) {
      throw new NotFoundException("Repository not found");
    }

    return this.prisma.gitCommit.findMany({
      where: {
        repositoryId,
        ...(unlinked ? { links: { none: {} } } : {}),
      },
      select: {
        id: true,
        repositoryId: true,
        sha: true,
        message: true,
        authorName: true,
        authorUserId: true,
        committedAt: true,
        createdAt: true,
        updatedAt: true,
        links: {
          select: { taskId: true },
        },
      },
      orderBy: { committedAt: "desc" },
      take: limit,
      skip: offset,
    });
  }

  async link(boardId: number, commitId: number, taskId: number) {
    const commit = await this.prisma.gitCommit.findFirst({
      where: { id: commitId, repository: { boardId } },
      select: { id: true },
    });
    if (!commit) {
      throw new NotFoundException("Commit not found");
    }

    const task = await this.prisma.task.findFirst({
      where: { id: taskId, boardId },
      select: { id: true },
    });
    if (!task) {
      throw new NotFoundException("Task not found");
    }

    return this.prisma.taskCommit.upsert({
      where: { commitId_taskId: { commitId, taskId } },
      create: { commitId, taskId },
      update: {},
      select: {
        id: true,
        commitId: true,
        taskId: true,
        createdAt: true,
      },
    });
  }

  async unlink(
    boardId: number,
    commitId: number,
    taskId: number,
  ): Promise<void> {
    const link = await this.prisma.taskCommit.findFirst({
      where: {
        commitId,
        taskId,
        commit: { repository: { boardId } },
      },
      select: { id: true },
    });
    if (!link) {
      throw new NotFoundException("Commit link not found");
    }

    await this.prisma.taskCommit.delete({ where: { id: link.id } });
  }
}
