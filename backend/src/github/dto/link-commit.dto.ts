import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const linkCommitSchema = z.object({
  taskId: z.number().int().positive(),
});

export class LinkCommitDto extends createZodDto(linkCommitSchema) {}
