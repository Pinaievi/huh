import { createZodDto } from "nestjs-zod";
import { z } from "zod";

const int32 = z.number().int().max(2147483647);

export const updateBoardColumnSchema = z
  .object({
    name: z.string().min(1).nullable().optional(),
    position: int32.nonnegative().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field is required",
  });

export class UpdateBoardColumnDto extends createZodDto(
  updateBoardColumnSchema,
) {}
