import { createZodDto } from "nestjs-zod";
import { z } from "zod";

const int32 = z.number().int().max(2147483647);

export const linkCommitSchema = z.object({
  taskId: int32.positive(),
});

export class LinkCommitDto extends createZodDto(linkCommitSchema) {}
