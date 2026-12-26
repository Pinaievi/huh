import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { NotificationType, Prisma } from "@prisma/client";
import { PrismaService } from "src/database/prisma.service";
import { NotificationService } from "src/notification/services/notification.service";
import { CommentDto } from "../dto/comment.dto";

const commentSelect = {
  id: true,
  taskId: true,
  authorId: true,
  body: true,
  createdAt: true,
  updatedAt: true,
  editedAt: true,
  author: {
    select: {
      id: true,
      username: true,
      email: true,
    },
  },
} satisfies Prisma.TaskCommentSelect;

type CommentRow = Prisma.TaskCommentGetPayload<{
  select: typeof commentSelect;
}>;

function present(comment: CommentRow) {
  return {
    ...comment,
    edited: comment.editedAt != null,
  };
}

@Injectable()
export class TaskCommentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
  ) {}

  async findAll(boardId: number, taskId: number) {
    await this.findTask(boardId, taskId);
    const comments = await this.prisma.taskComment.findMany({
      where: { taskId },
      select: commentSelect,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    return comments.map(present);
  }

  async create(
    boardId: number,
    taskId: number,
    authorId: number,
    dto: CommentDto,
  ) {
    const task = await this.prisma.task.findFirst({
      where: { id: taskId, boardId },
      select: {
        id: true,
        creatorId: true,
        issueNumber: true,
        board: { select: { name: true, code: true } },
        assignees: { select: { userId: true } },
      },
    });
    if (!task) {
      throw new NotFoundException("Task not found");
    }

    const comment = await this.prisma.taskComment.create({
      data: { taskId, authorId, body: dto.body },
      select: commentSelect,
    });
    const presented = present(comment);

    const recipients = new Set([
      task.creatorId,
      ...task.assignees.map((assignee) => assignee.userId),
    ]);
    recipients.delete(authorId);
    const payload = {
      task_id: task.id,
      task_ref: `${task.board.code}-${task.issueNumber}`,
      board_name: task.board.name,
      comment_preview: dto.body.slice(0, 100),
    };
    await Promise.all(
      [...recipients].map((userId) =>
        this.notifications.create(
          userId,
          NotificationType.TASK_COMMENTED,
          payload,
        ),
      ),
    );

    return presented;
  }

  async update(
    boardId: number,
    taskId: number,
    commentId: number,
    userId: number,
    dto: CommentDto,
  ) {
    const comment = await this.findComment(boardId, taskId, commentId);
    if (comment.authorId !== userId) {
      throw new ForbiddenException("Only the comment author can edit it");
    }
    if (comment.body === dto.body) {
      return present(comment);
    }
    const updated = await this.prisma.taskComment.update({
      where: { id: commentId },
      data: { body: dto.body, editedAt: new Date() },
      select: commentSelect,
    });
    return present(updated);
  }

  async delete(
    boardId: number,
    taskId: number,
    commentId: number,
    userId: number,
  ): Promise<void> {
    const comment = await this.findComment(boardId, taskId, commentId);
    const membership = await this.prisma.boardMember.findUnique({
      where: { boardId_userId: { boardId, userId } },
      select: { role: true },
    });
    if (comment.authorId !== userId && membership?.role !== "OWNER") {
      throw new ForbiddenException(
        "Only the author or board owner can delete it",
      );
    }
    await this.prisma.taskComment.delete({ where: { id: commentId } });
  }

  private async findTask(boardId: number, taskId: number) {
    const task = await this.prisma.task.findFirst({
      where: { id: taskId, boardId },
      select: { id: true },
    });
    if (!task) {
      throw new NotFoundException("Task not found");
    }
    return task;
  }

  private async findComment(
    boardId: number,
    taskId: number,
    commentId: number,
  ) {
    const comment = await this.prisma.taskComment.findFirst({
      where: { id: commentId, taskId, task: { boardId } },
      select: commentSelect,
    });
    if (!comment) {
      throw new NotFoundException("Comment not found");
    }
    return comment;
  }
}
