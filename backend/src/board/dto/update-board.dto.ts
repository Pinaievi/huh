import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const updateBoardSchema = z
  .object({
    name: z.string().min(1).nullable().optional(),
    allowEditOthers: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field is required",
  });

export class UpdateBoardDto extends createZodDto(updateBoardSchema) {}
