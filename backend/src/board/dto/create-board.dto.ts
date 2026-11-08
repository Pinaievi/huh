import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const createBoardSchema = z.object({
  name: z.string().min(1).optional(),
  allowEditOthers: z.boolean().optional(),
});

export class CreateBoardDto extends createZodDto(createBoardSchema) {}
