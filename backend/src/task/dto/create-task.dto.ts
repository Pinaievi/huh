import { createZodDto } from "nestjs-zod";
import { z } from "zod";

const int32 = z.number().int().max(2147483647);

export const createTaskSchema = z.object({
  columnId: int32.positive(),
  sprintId: int32.positive().nullable().optional(),
  parentTaskId: int32.positive().nullable().optional(),
  title: z.string().min(1).optional(),
  description: z.string().optional(),
  estimateMinutes: int32.nonnegative().nullable().optional(),
  deadline: z.string().datetime().nullable().optional(),
  position: int32.nonnegative().optional(),
});

export class CreateTaskDto extends createZodDto(createTaskSchema) {}
