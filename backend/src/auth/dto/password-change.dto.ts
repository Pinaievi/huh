import { z } from "zod";
import { createZodDto } from "nestjs-zod";

export const passwordChangeSchema = z.object({
  oldPassword: z
    .string()
    .min(6, "Old password must be at least 6 characters long"),
  newPassword: z
    .string()
    .min(6, "New password must be at least 6 characters long"),
});

export class PasswordChangeDto extends createZodDto(passwordChangeSchema) {}
