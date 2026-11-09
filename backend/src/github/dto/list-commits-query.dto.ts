import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const listCommitsQuerySchema = z.object({
  unlinked: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
});

export class ListCommitsQueryDto extends createZodDto(listCommitsQuerySchema) {}
