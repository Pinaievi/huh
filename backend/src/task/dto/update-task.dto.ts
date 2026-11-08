import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const updateTaskSchema = z
  .object({
    columnId: z.number().int().positive().optional(),
    sprintId: z.number().int().positive().nullable().optional(),
    parentTaskId: z.number().int().positive().nullable().optional(),
    title: z.string().min(1).nullable().optional(),
    description: z.string().nullable().optional(),
    estimateMinutes: z.number().int().nonnegative().nullable().optional(),
    position: z.number().int().nonnegative().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field is required",
  });

export class UpdateTaskDto extends createZodDto(updateTaskSchema) {}
