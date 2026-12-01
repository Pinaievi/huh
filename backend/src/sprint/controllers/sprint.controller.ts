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
import { CreateSprintDto, createSprintSchema } from "../dto/create-sprint.dto";
import { UpdateSprintDto, updateSprintSchema } from "../dto/update-sprint.dto";
import { SprintService } from "../services/sprint.service";

@Controller("boards/:boardId/sprints")
@UseGuards(BoardMemberGuard)
export class SprintController {
  constructor(private readonly sprintService: SprintService) {}

  @Post()
  @UseGuards(BoardOwnerGuard)
  create(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Body(new ZodValidationPipe(createSprintSchema)) dto: CreateSprintDto,
  ) {
    return this.sprintService.create(boardId, dto);
  }

  @Get()
  findAll(@Param("boardId", ParseInt32Pipe) boardId: number) {
    return this.sprintService.findAll(boardId);
  }

  @Get(":sprintId/report")
  getReport(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("sprintId", ParseInt32Pipe) sprintId: number,
  ) {
    return this.sprintService.getReport(boardId, sprintId);
  }

  @Get(":sprintId")
  findOne(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("sprintId", ParseInt32Pipe) sprintId: number,
  ) {
    return this.sprintService.findOne(boardId, sprintId);
  }

  @Patch(":sprintId")
  @UseGuards(BoardOwnerGuard)
  update(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("sprintId", ParseInt32Pipe) sprintId: number,
    @Body(new ZodValidationPipe(updateSprintSchema)) dto: UpdateSprintDto,
  ) {
    return this.sprintService.update(boardId, sprintId, dto);
  }

  @Delete(":sprintId")
  @UseGuards(BoardOwnerGuard)
  delete(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("sprintId", ParseInt32Pipe) sprintId: number,
  ) {
    return this.sprintService.delete(boardId, sprintId);
  }
}
