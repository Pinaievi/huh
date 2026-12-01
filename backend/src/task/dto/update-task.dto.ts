import { createZodDto } from "nestjs-zod";
import { z } from "zod";

const int32 = z.number().int().max(2147483647);

export const updateTaskSchema = z
  .object({
    columnId: int32.positive().optional(),
    sprintId: int32.positive().nullable().optional(),
    parentTaskId: int32.positive().nullable().optional(),
    title: z.string().min(1).nullable().optional(),
    description: z.string().nullable().optional(),
    estimateMinutes: int32.nonnegative().nullable().optional(),
    spentMinutes: int32.nonnegative().optional(),
    deadline: z.string().datetime().nullable().optional(),
    position: int32.nonnegative().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field is required",
  });

export class UpdateTaskDto extends createZodDto(updateTaskSchema) {}
