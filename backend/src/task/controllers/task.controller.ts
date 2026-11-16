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
import { BoardMemberGuard } from "src/shared/guards/board-member.guard";
import { BoardOwnerGuard } from "src/shared/guards/board-owner.guard";
import { CreateTaskDto, createTaskSchema } from "../dto/create-task.dto";
import { UpdateTaskDto, updateTaskSchema } from "../dto/update-task.dto";
import {
  CreateAssignmentDto,
  createAssignmentSchema,
} from "../dto/create-assignment.dto";
import { TaskService } from "../services/task.service";

@Controller("boards/:boardId/tasks")
@UseGuards(BoardMemberGuard)
export class TaskController {
  constructor(private readonly taskService: TaskService) {}

  @Post()
  create(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @User("id") userId: number,
    @Body(new ZodValidationPipe(createTaskSchema)) dto: CreateTaskDto,
  ) {
    return this.taskService.create(boardId, userId, dto);
  }

  @Get()
  findAll(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @User("id") userId: number,
  ) {
    return this.taskService.findAll(boardId, userId);
  }

  @Get(":taskId")
  findOne(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("taskId", ParseInt32Pipe) taskId: number,
    @User("id") userId: number,
  ) {
    return this.taskService.findOne(boardId, taskId, userId);
  }

  @Patch(":taskId")
  update(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("taskId", ParseInt32Pipe) taskId: number,
    @User("id") userId: number,
    @Body(new ZodValidationPipe(updateTaskSchema)) dto: UpdateTaskDto,
  ) {
    return this.taskService.update(boardId, taskId, userId, dto);
  }

  @Delete(":taskId")
  @UseGuards(BoardOwnerGuard)
  delete(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("taskId", ParseInt32Pipe) taskId: number,
  ) {
    return this.taskService.delete(boardId, taskId);
  }

  @Post(":taskId/assignments")
  assign(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("taskId", ParseInt32Pipe) taskId: number,
    @User("id") actorId: number,
    @Body(new ZodValidationPipe(createAssignmentSchema))
    dto: CreateAssignmentDto,
  ) {
    return this.taskService.assign(boardId, taskId, actorId, dto.userId);
  }

  @Delete(":taskId/assignments/:assignmentId")
  unassign(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("taskId", ParseInt32Pipe) taskId: number,
    @Param("assignmentId", ParseInt32Pipe) assignmentId: number,
    @User("id") userId: number,
  ) {
    return this.taskService.unassign(boardId, taskId, assignmentId, userId);
  }
}
