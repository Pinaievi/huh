import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const createSprintSchema = z.object({
  name: z.string().min(1).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  status: z.enum(["PLANNED", "ACTIVE", "COMPLETED"]).optional(),
});

export class CreateSprintDto extends createZodDto(createSprintSchema) {}
