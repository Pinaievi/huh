import { z } from "zod";
import { createZodDto } from "nestjs-zod";

export const loginSchema = z.object({
  email: z
    .email("Invalid email address")
    .transform((email) => email.toLowerCase()),
  password: z.string().min(6, "Password must be at least 6 characters long"),
});

export class LoginDto extends createZodDto(loginSchema) {}
