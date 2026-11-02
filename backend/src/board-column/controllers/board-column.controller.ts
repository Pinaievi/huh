import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { ZodValidationPipe } from "nestjs-zod";
import { User } from "src/shared/decorators/user.decorator";
import { BoardMemberGuard } from "src/shared/guards/board-member.guard";
import { BoardOwnerGuard } from "src/shared/guards/board-owner.guard";
import {
  CreateBoardColumnDto,
  createBoardColumnSchema,
} from "../dto/create-board-column.dto";
import {
  UpdateBoardColumnDto,
  updateBoardColumnSchema,
} from "../dto/update-board-column.dto";
import { BoardColumnService } from "../services/board-column.service";

@Controller("boards/:boardId/columns")
@UseGuards(BoardMemberGuard)
export class BoardColumnController {
  constructor(private readonly boardColumnService: BoardColumnService) {}

  @Post()
  @UseGuards(BoardOwnerGuard)
  create(
    @Param("boardId", ParseIntPipe) boardId: number,
    @Body(new ZodValidationPipe(createBoardColumnSchema))
    dto: CreateBoardColumnDto,
  ) {
    return this.boardColumnService.create(boardId, dto);
  }

  @Get()
  findAll(@Param("boardId", ParseIntPipe) boardId: number) {
    return this.boardColumnService.findAll(boardId);
  }

  @Get(":columnId")
  findOne(
    @Param("boardId", ParseIntPipe) boardId: number,
    @Param("columnId", ParseIntPipe) columnId: number,
  ) {
    return this.boardColumnService.findOne(boardId, columnId);
  }

  @Patch(":columnId")
  @UseGuards(BoardOwnerGuard)
  update(
    @Param("boardId", ParseIntPipe) boardId: number,
    @Param("columnId", ParseIntPipe) columnId: number,
    @Body(new ZodValidationPipe(updateBoardColumnSchema))
    dto: UpdateBoardColumnDto,
  ) {
    return this.boardColumnService.update(boardId, columnId, dto);
  }

  @Delete(":columnId")
  @UseGuards(BoardOwnerGuard)
  delete(
    @Param("boardId", ParseIntPipe) boardId: number,
    @Param("columnId", ParseIntPipe) columnId: number,
  ) {
    return this.boardColumnService.delete(boardId, columnId);
  }
}
