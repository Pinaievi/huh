import { createZodDto } from "nestjs-zod";
import { z } from "zod";

const columnId = z.number().int().positive().max(2147483647);

export const createTransitionSchema = z.object({
  fromColumnId: columnId,
  toColumnId: columnId,
});

export class CreateTransitionDto extends createZodDto(createTransitionSchema) {}
