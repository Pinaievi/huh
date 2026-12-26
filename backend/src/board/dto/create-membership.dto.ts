import { createZodDto } from "nestjs-zod";
import { z } from "zod";

const int32 = z.number().int().max(2147483647);

export const createMembershipSchema = z
  .object({
    userId: int32.positive().optional(),
    email: z
      .email()
      .transform((email) => email.toLowerCase())
      .optional(),
  })
  .refine(
    (value) => (value.userId === undefined) !== (value.email === undefined),
  );

export class CreateMembershipDto extends createZodDto(createMembershipSchema) {}
