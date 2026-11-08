import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const updateUserSchema = z
  .object({
    username: z
      .string()
      .min(3, "Username must be at least 3 characters long")
      .optional(),
    email: z.email("Invalid email address").optional(),
    notificationChannel: z.enum(["WEB", "TELEGRAM"]).optional(),
    telegramChatId: z.string().min(1).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field is required",
  });

export class UpdateUserDto extends createZodDto(updateUserSchema) {}
