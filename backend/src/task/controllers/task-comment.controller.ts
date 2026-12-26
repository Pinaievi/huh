import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { ZodValidationPipe } from "nestjs-zod";
import { BoardMemberGuard } from "src/shared/guards/board-member.guard";
import { ParseInt32Pipe } from "src/shared/pipes/parse-int32.pipe";
import { User } from "src/shared/decorators/user.decorator";
import { CommentDto, commentSchema } from "../dto/comment.dto";
import { TaskCommentService } from "../services/task-comment.service";

@Controller("boards/:boardId/tasks/:taskId/comments")
@UseGuards(BoardMemberGuard)
export class TaskCommentController {
  constructor(private readonly comments: TaskCommentService) {}

  @Get()
  findAll(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("taskId", ParseInt32Pipe) taskId: number,
  ) {
    return this.comments.findAll(boardId, taskId);
  }

  @Post()
  create(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("taskId", ParseInt32Pipe) taskId: number,
    @User("id") userId: number,
    @Body(new ZodValidationPipe(commentSchema)) dto: CommentDto,
  ) {
    return this.comments.create(boardId, taskId, userId, dto);
  }

  @Patch(":commentId")
  update(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("taskId", ParseInt32Pipe) taskId: number,
    @Param("commentId", ParseInt32Pipe) commentId: number,
    @User("id") userId: number,
    @Body(new ZodValidationPipe(commentSchema)) dto: CommentDto,
  ) {
    return this.comments.update(boardId, taskId, commentId, userId, dto);
  }

  @Delete(":commentId")
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("taskId", ParseInt32Pipe) taskId: number,
    @Param("commentId", ParseInt32Pipe) commentId: number,
    @User("id") userId: number,
  ) {
    return this.comments.delete(boardId, taskId, commentId, userId);
  }
}
