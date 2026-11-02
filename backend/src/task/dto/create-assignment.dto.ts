import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const createAssignmentSchema = z.object({
  userId: z.number().int().positive(),
});

export class CreateAssignmentDto extends createZodDto(createAssignmentSchema) {}
