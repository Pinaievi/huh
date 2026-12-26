import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const commentSchema = z.object({
  body: z.string().trim().min(1).max(5000),
});

export class CommentDto extends createZodDto(commentSchema) {}
