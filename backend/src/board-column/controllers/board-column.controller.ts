import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { ZodValidationPipe } from "nestjs-zod";
import { BoardMemberGuard } from "src/shared/guards/board-member.guard";
import { BoardOwnerGuard } from "src/shared/guards/board-owner.guard";
import { ParseInt32Pipe } from "src/shared/pipes/parse-int32.pipe";
import {
  CreateBoardColumnDto,
  createBoardColumnSchema,
} from "../dto/create-board-column.dto";
import {
  UpdateBoardColumnDto,
  updateBoardColumnSchema,
} from "../dto/update-board-column.dto";
import {
  CreateTransitionDto,
  createTransitionSchema,
} from "../dto/create-transition.dto";
import { BoardColumnService } from "../services/board-column.service";

@Controller("boards/:boardId/columns")
@UseGuards(BoardMemberGuard)
export class BoardColumnController {
  constructor(private readonly boardColumnService: BoardColumnService) {}

  @Post()
  @UseGuards(BoardOwnerGuard)
  create(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Body(new ZodValidationPipe(createBoardColumnSchema))
    dto: CreateBoardColumnDto,
  ) {
    return this.boardColumnService.create(boardId, dto);
  }

  @Get("transitions")
  listTransitions(@Param("boardId", ParseInt32Pipe) boardId: number) {
    return this.boardColumnService.listTransitions(boardId);
  }

  @Post("transitions")
  @UseGuards(BoardOwnerGuard)
  createTransition(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Body(new ZodValidationPipe(createTransitionSchema))
    dto: CreateTransitionDto,
  ) {
    return this.boardColumnService.createTransition(boardId, dto);
  }

  @Delete("transitions/:transitionId")
  @UseGuards(BoardOwnerGuard)
  deleteTransition(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("transitionId", ParseInt32Pipe) transitionId: number,
  ) {
    return this.boardColumnService.deleteTransition(boardId, transitionId);
  }

  @Get()
  findAll(@Param("boardId", ParseInt32Pipe) boardId: number) {
    return this.boardColumnService.findAll(boardId);
  }

  @Get(":columnId")
  findOne(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("columnId", ParseInt32Pipe) columnId: number,
  ) {
    return this.boardColumnService.findOne(boardId, columnId);
  }

  @Patch(":columnId")
  @UseGuards(BoardOwnerGuard)
  update(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("columnId", ParseInt32Pipe) columnId: number,
    @Body(new ZodValidationPipe(updateBoardColumnSchema))
    dto: UpdateBoardColumnDto,
  ) {
    return this.boardColumnService.update(boardId, columnId, dto);
  }

  @Delete(":columnId")
  @UseGuards(BoardOwnerGuard)
  delete(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("columnId", ParseInt32Pipe) columnId: number,
  ) {
    return this.boardColumnService.delete(boardId, columnId);
  }
}
