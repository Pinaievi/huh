import { Body, Controller, Delete, Get, Patch } from "@nestjs/common";
import { ZodValidationPipe } from "nestjs-zod";
import { User } from "src/shared/decorators/user.decorator";
import { UpdateUserDto, updateUserSchema } from "../dto/update-user.dto";
import { UserService } from "../services/user.service";

@Controller("users")
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get("me")
  async find(@User("id") userId: number) {
    return this.userService.find(userId);
  }

  @Patch("me")
  async update(
    @User("id") userId: number,
    @Body(new ZodValidationPipe(updateUserSchema)) dto: UpdateUserDto,
  ) {
    return this.userService.update(userId, dto);
  }

  @Delete("me")
  async delete(@User("id") userId: number): Promise<void> {
    await this.userService.delete(userId);
  }
}
