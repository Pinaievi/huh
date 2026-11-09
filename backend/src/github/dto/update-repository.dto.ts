import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const updateRepositorySchema = z.object({
  accessToken: z.string().min(1),
});

export class UpdateRepositoryDto extends createZodDto(updateRepositorySchema) {}
