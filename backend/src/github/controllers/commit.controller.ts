import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from "@nestjs/common";
import { ZodValidationPipe } from "nestjs-zod";
import { BoardMemberGuard } from "src/shared/guards/board-member.guard";
import { ParseInt32Pipe } from "src/shared/pipes/parse-int32.pipe";
import { LinkCommitDto, linkCommitSchema } from "../dto/link-commit.dto.js";
import { CommitLinkService } from "../services/commit-link.service.js";

@Controller("boards/:boardId")
@UseGuards(BoardMemberGuard)
export class CommitController {
  constructor(private readonly commitLinkService: CommitLinkService) {}

  @Get("tasks/:taskId/commits")
  listForTask(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("taskId", ParseInt32Pipe) taskId: number,
  ) {
    return this.commitLinkService.listForTask(boardId, taskId);
  }

  @Post("commits/:commitId/tasks")
  @HttpCode(HttpStatus.OK)
  link(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("commitId", ParseInt32Pipe) commitId: number,
    @Body(new ZodValidationPipe(linkCommitSchema)) dto: LinkCommitDto,
  ) {
    return this.commitLinkService.link(boardId, commitId, dto.taskId);
  }

  @Delete("commits/:commitId/tasks/:taskId")
  @HttpCode(HttpStatus.OK)
  unlink(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("commitId", ParseInt32Pipe) commitId: number,
    @Param("taskId", ParseInt32Pipe) taskId: number,
  ) {
    return this.commitLinkService.unlink(boardId, commitId, taskId);
  }
}
