import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const updateMembershipSchema = z.object({
  role: z.enum(["OWNER", "MEMBER"]),
});

export class UpdateMembershipDto extends createZodDto(updateMembershipSchema) {}
