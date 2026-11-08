import { Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "src/database/prisma.service";
import { CreateSprintDto } from "../dto/create-sprint.dto";
import { UpdateSprintDto } from "../dto/update-sprint.dto";

const sprintSelect = {
  id: true,
  boardId: true,
  name: true,
  startDate: true,
  endDate: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.SprintSelect;

@Injectable()
export class SprintService {
  constructor(private readonly prismaService: PrismaService) {}

  create(boardId: number, dto: CreateSprintDto) {
    return this.prismaService.sprint.create({
      data: { boardId, ...dto },
      select: sprintSelect,
    });
  }

  findAll(boardId: number) {
    return this.prismaService.sprint.findMany({
      where: { boardId },
      select: sprintSelect,
      orderBy: { startDate: "asc" },
    });
  }

  async findOne(boardId: number, sprintId: number) {
    const sprint = await this.prismaService.sprint.findFirst({
      where: { id: sprintId, boardId },
      select: sprintSelect,
    });

    if (!sprint) {
      throw new NotFoundException("Sprint not found");
    }

    return sprint;
  }

  async update(boardId: number, sprintId: number, dto: UpdateSprintDto) {
    await this.findOne(boardId, sprintId);

    return this.prismaService.sprint.update({
      where: { id: sprintId },
      data: dto,
      select: sprintSelect,
    });
  }

  async delete(boardId: number, sprintId: number): Promise<void> {
    await this.findOne(boardId, sprintId);
    await this.prismaService.sprint.delete({ where: { id: sprintId } });
  }
}
