import { createZodDto } from "nestjs-zod";
import { z } from "zod";

const int32 = z.number().int().max(2147483647);

export const createAssignmentSchema = z.object({
  userId: int32.positive(),
});

export class CreateAssignmentDto extends createZodDto(createAssignmentSchema) {}
