import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const createMembershipSchema = z.object({
  userId: z.number().int().positive(),
});

export class CreateMembershipDto extends createZodDto(createMembershipSchema) {}
