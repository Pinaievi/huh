import { Module } from "@nestjs/common";
import { APP_GUARD, APP_PIPE } from "@nestjs/core";
import { ConfigModule } from "@nestjs/config";
import { ZodValidationPipe } from "nestjs-zod";

import { AppConfig, DbConfig } from "./config.js";
import { AuthModule } from "./auth/auth.module.js";
import { HealthModule } from "./health/health.module.js";
import { AuthGuard } from "./shared/guards/auth.guard.js";
import { UserModule } from "./user/user.module.js";
import { BoardModule } from "./board/board.module.js";
import { BoardColumnModule } from "./board-column/board-column.module.js";
import { SprintModule } from "./sprint/sprint.module.js";
import { TaskModule } from "./task/task.module.js";
import { DatabaseModule } from "./database/database.module.js";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    DatabaseModule,
    AuthModule,
    UserModule,
    BoardModule,
    BoardColumnModule,
    SprintModule,
    TaskModule,
    HealthModule,
  ],
  providers: [
    AppConfig,
    DbConfig,
    {
      provide: APP_PIPE,
      useClass: ZodValidationPipe,
    },
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
  ],
})
export class AppModule {}
