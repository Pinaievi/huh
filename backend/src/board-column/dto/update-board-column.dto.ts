import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const updateBoardColumnSchema = z
  .object({
    name: z.string().min(1).nullable().optional(),
    position: z.number().int().nonnegative().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field is required",
  });

export class UpdateBoardColumnDto extends createZodDto(
  updateBoardColumnSchema,
) {}
