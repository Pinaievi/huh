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
import { BoardOwnerGuard } from "src/shared/guards/board-owner.guard";
import { ParseInt32Pipe } from "src/shared/pipes/parse-int32.pipe";
import {
  CreateMembershipDto,
  createMembershipSchema,
} from "../dto/create-membership.dto";
import {
  UpdateMembershipDto,
  updateMembershipSchema,
} from "../dto/update-membership.dto";
import { MembershipService } from "../services/membership.service";

@Controller("boards/:boardId/members")
export class MembershipController {
  constructor(private readonly membershipService: MembershipService) {}

  @Post()
  @UseGuards(BoardOwnerGuard)
  create(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Body(new ZodValidationPipe(createMembershipSchema))
    dto: CreateMembershipDto,
  ) {
    return this.membershipService.create(boardId, dto);
  }

  @Get()
  findAll(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @User("id") userId: number,
  ) {
    return this.membershipService.findAll(boardId, userId);
  }

  @Get(":memberId")
  findOne(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("memberId", ParseInt32Pipe) memberId: number,
    @User("id") userId: number,
  ) {
    return this.membershipService.findOne(boardId, memberId, userId);
  }

  @Patch(":memberId")
  @UseGuards(BoardOwnerGuard)
  update(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("memberId", ParseInt32Pipe) memberId: number,
    @Body(new ZodValidationPipe(updateMembershipSchema))
    dto: UpdateMembershipDto,
  ) {
    return this.membershipService.update(boardId, memberId, dto);
  }

  @Delete(":memberId")
  delete(
    @Param("boardId", ParseInt32Pipe) boardId: number,
    @Param("memberId", ParseInt32Pipe) memberId: number,
    @User("id") userId: number,
  ) {
    return this.membershipService.delete(boardId, memberId, userId);
  }
}
