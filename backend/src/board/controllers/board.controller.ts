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
import { User } from "src/shared/decorators/user.decorator";
import { ParseInt32Pipe } from "src/shared/pipes/parse-int32.pipe";
import { BoardOwnerGuard } from "src/shared/guards/board-owner.guard";
import { CreateBoardDto, createBoardSchema } from "../dto/create-board.dto";
import { UpdateBoardDto, updateBoardSchema } from "../dto/update-board.dto";
import { BoardService } from "../services/board.service";

@Controller("boards")
export class BoardController {
  constructor(private readonly boardService: BoardService) {}

  @Post()
  create(
    @User("id") userId: number,
    @Body(new ZodValidationPipe(createBoardSchema)) dto: CreateBoardDto,
  ) {
    return this.boardService.create(userId, dto);
  }

  @Get()
  findAll(@User("id") userId: number) {
    return this.boardService.findAll(userId);
  }

  @Get(":boardId")
  findOne(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @User("id") userId: number,
  ) {
    return this.boardService.findOne(boardId, userId);
  }

  @Patch(":boardId")
  @UseGuards(BoardOwnerGuard)
  update(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Body(new ZodValidationPipe(updateBoardSchema)) dto: UpdateBoardDto,
  ) {
    return this.boardService.update(boardId, dto);
  }

  @Delete(":boardId")
  @UseGuards(BoardOwnerGuard)
  delete(@Param("boardId", ParseInt32Pipe) boardId: number) {
    return this.boardService.delete(boardId);
  }
}
