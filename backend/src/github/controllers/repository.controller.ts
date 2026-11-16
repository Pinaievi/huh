import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ZodValidationPipe } from "nestjs-zod";
import { BoardMemberGuard } from "src/shared/guards/board-member.guard";
import { BoardOwnerGuard } from "src/shared/guards/board-owner.guard";
import {
  CreateRepositoryDto,
  createRepositorySchema,
} from "../dto/create-repository.dto.js";
import { ListCommitsQueryDto } from "../dto/list-commits-query.dto.js";
import {
  UpdateRepositoryDto,
  updateRepositorySchema,
} from "../dto/update-repository.dto.js";
import { CommitLinkService } from "../services/commit-link.service.js";
import { RepositoryService } from "../services/repository.service.js";

@Controller("boards/:boardId/repositories")
@UseGuards(BoardMemberGuard)
export class RepositoryController {
  constructor(
    private readonly repositoryService: RepositoryService,
    private readonly commitLinkService: CommitLinkService,
  ) {}

  @Post()
  @UseGuards(BoardOwnerGuard)
  create(
    @Param("boardId", ParseIntPipe) boardId: number,
    @Body(new ZodValidationPipe(createRepositorySchema))
    dto: CreateRepositoryDto,
  ) {
    return this.repositoryService.create(boardId, dto);
  }

  @Get()
  findAll(@Param("boardId", ParseIntPipe) boardId: number) {
    return this.repositoryService.findAll(boardId);
  }

  @Patch(":repositoryId")
  @UseGuards(BoardOwnerGuard)
  updateToken(
    @Param("boardId", ParseIntPipe) boardId: number,
    @Param("repositoryId", ParseIntPipe) repositoryId: number,
    @Body(new ZodValidationPipe(updateRepositorySchema))
    dto: UpdateRepositoryDto,
  ) {
    return this.repositoryService.updateToken(
      boardId,
      repositoryId,
      dto.accessToken,
    );
  }

  @Delete(":repositoryId")
  @UseGuards(BoardOwnerGuard)
  @HttpCode(HttpStatus.OK)
  delete(
    @Param("boardId", ParseIntPipe) boardId: number,
    @Param("repositoryId", ParseIntPipe) repositoryId: number,
  ) {
    return this.repositoryService.delete(boardId, repositoryId);
  }

  @Get(":repositoryId/commits")
  listCommits(
    @Param("boardId", ParseIntPipe) boardId: number,
    @Param("repositoryId", ParseIntPipe) repositoryId: number,
    @Query() query: ListCommitsQueryDto,
  ) {
    return this.commitLinkService.listForRepository(
      boardId,
      repositoryId,
      query.unlinked ?? false,
      query.limit,
      query.offset,
    );
  }
}
