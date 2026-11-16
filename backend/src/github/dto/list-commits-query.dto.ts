import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const listCommitsQuerySchema = z.object({
  unlinked: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().nonnegative().default(0),
});

export class ListCommitsQueryDto extends createZodDto(listCommitsQuerySchema) {}
