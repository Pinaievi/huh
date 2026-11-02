import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const createBoardColumnSchema = z.object({
  name: z.string().min(1).optional(),
  position: z.number().int().nonnegative().optional(),
});

export class CreateBoardColumnDto extends createZodDto(
  createBoardColumnSchema,
) {}
