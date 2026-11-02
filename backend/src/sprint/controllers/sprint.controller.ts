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
import { BoardMemberGuard } from "src/shared/guards/board-member.guard";
import { BoardOwnerGuard } from "src/shared/guards/board-owner.guard";
import {
  CreateSprintDto,
  createSprintSchema,
} from "../dto/create-sprint.dto";
import {
  UpdateSprintDto,
  updateSprintSchema,
} from "../dto/update-sprint.dto";
import { SprintService } from "../services/sprint.service";

@Controller("boards/:boardId/sprints")
@UseGuards(BoardMemberGuard)
export class SprintController {
  constructor(private readonly sprintService: SprintService) {}

  @Post()
  @UseGuards(BoardOwnerGuard)
  create(
    @Param("boardId", ParseIntPipe) boardId: number,
    @Body(new ZodValidationPipe(createSprintSchema)) dto: CreateSprintDto,
  ) {
    return this.sprintService.create(boardId, dto);
  }

  @Get()
  findAll(@Param("boardId", ParseIntPipe) boardId: number) {
    return this.sprintService.findAll(boardId);
  }

  @Get(":sprintId")
  findOne(
    @Param("boardId", ParseIntPipe) boardId: number,
    @Param("sprintId", ParseIntPipe) sprintId: number,
  ) {
    return this.sprintService.findOne(boardId, sprintId);
  }

  @Patch(":sprintId")
  @UseGuards(BoardOwnerGuard)
  update(
    @Param("boardId", ParseIntPipe) boardId: number,
    @Param("sprintId", ParseIntPipe) sprintId: number,
    @Body(new ZodValidationPipe(updateSprintSchema)) dto: UpdateSprintDto,
  ) {
    return this.sprintService.update(boardId, sprintId, dto);
  }

  @Delete(":sprintId")
  @UseGuards(BoardOwnerGuard)
  delete(
    @Param("boardId", ParseIntPipe) boardId: number,
    @Param("sprintId", ParseIntPipe) sprintId: number,
  ) {
    return this.sprintService.delete(boardId, sprintId);
  }
}
