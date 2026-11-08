import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const updateSprintSchema = z
  .object({
    name: z.string().min(1).nullable().optional(),
    startDate: z.string().datetime().nullable().optional(),
    endDate: z.string().datetime().nullable().optional(),
    status: z.enum(["PLANNED", "ACTIVE", "COMPLETED"]).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field is required",
  });

export class UpdateSprintDto extends createZodDto(updateSprintSchema) {}
