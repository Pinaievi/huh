import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module.js";
import { UserController } from "./controllers/user.controller.js";
import { UserService } from "./services/user.service.js";

@Module({
  imports: [DatabaseModule],
  controllers: [UserController],
  providers: [UserService],
})
export class UserModule {}
