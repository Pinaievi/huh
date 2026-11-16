import { createZodDto } from "nestjs-zod";
import { z } from "zod";

const int32 = z.number().int().max(2147483647);

export const createBoardColumnSchema = z.object({
  name: z.string().min(1).optional(),
  position: int32.nonnegative().optional(),
});

export class CreateBoardColumnDto extends createZodDto(
  createBoardColumnSchema,
) {}
