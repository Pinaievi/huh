import { z } from "zod";
import { createZodDto } from "nestjs-zod";

export const registerSchema = z.object({
  username: z.string().min(3, "Username must be at least 3 characters long"),
  email: z
    .email("Invalid email address")
    .transform((email) => email.toLowerCase()),
  password: z.string().min(6, "Password must be at least 6 characters long"),
});

export class RegisterDto extends createZodDto(registerSchema) {}
