import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const updateUserSchema = z
  .object({
    username: z
      .string()
      .min(3, "Username must be at least 3 characters long")
      .optional(),
    email: z
      .email("Invalid email address")
      .transform((email) => email.toLowerCase())
      .optional(),
    notificationChannel: z.enum(["WEB", "TELEGRAM"]).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field is required",
  });

export class UpdateUserDto extends createZodDto(updateUserSchema) {}
