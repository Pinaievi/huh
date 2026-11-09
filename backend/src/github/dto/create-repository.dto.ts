import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const createRepositorySchema = z.object({
  url: z
    .string()
    .trim()
    .regex(
      /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\.git)?\/?$/,
      "URL must look like https://github.com/owner/repo",
    ),
  accessToken: z.string().min(1),
});

export class CreateRepositoryDto extends createZodDto(createRepositorySchema) {}
