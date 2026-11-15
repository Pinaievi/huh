import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const createMembershipSchema = z
  .object({
    userId: z.number().int().positive().optional(),
    email: z
      .email()
      .transform((email) => email.toLowerCase())
      .optional(),
  })
  .refine(
    (value) => (value.userId === undefined) !== (value.email === undefined),
  );

export class CreateMembershipDto extends createZodDto(createMembershipSchema) {}
