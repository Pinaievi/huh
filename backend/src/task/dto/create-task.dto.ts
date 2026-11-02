import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const createTaskSchema = z.object({
  columnId: z.number().int().positive(),
  sprintId: z.number().int().positive().nullable().optional(),
  parentTaskId: z.number().int().positive().nullable().optional(),
  title: z.string().min(1).optional(),
  description: z.string().optional(),
  estimateMinutes: z.number().int().nonnegative().nullable().optional(),
  position: z.number().int().nonnegative().optional(),
});

export class CreateTaskDto extends createZodDto(createTaskSchema) {}
