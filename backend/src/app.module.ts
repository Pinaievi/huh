import { Module } from "@nestjs/common";
import { APP_GUARD, APP_PIPE } from "@nestjs/core";
import { ConfigModule } from "@nestjs/config";
import { ScheduleModule } from "@nestjs/schedule";
import { ZodValidationPipe } from "nestjs-zod";

import { AppConfig, DbConfig, RedisConfig, TelegramConfig } from "./config.js";
import { AuthModule } from "./auth/auth.module.js";
import { HealthModule } from "./health/health.module.js";
import { AuthGuard } from "./shared/guards/auth.guard.js";
import { UserModule } from "./user/user.module.js";
import { BoardModule } from "./board/board.module.js";
import { BoardColumnModule } from "./board-column/board-column.module.js";
import { SprintModule } from "./sprint/sprint.module.js";
import { TaskModule } from "./task/task.module.js";
import { DatabaseModule } from "./database/database.module.js";
import { GithubModule } from "./github/github.module.js";
import { NotificationModule } from "./notification/notification.module.js";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ScheduleModule.forRoot(),
    DatabaseModule,
    AuthModule,
    UserModule,
    BoardModule,
    BoardColumnModule,
    SprintModule,
    TaskModule,
    GithubModule,
    NotificationModule,
    HealthModule,
  ],
  providers: [
    AppConfig,
    DbConfig,
    RedisConfig,
    TelegramConfig,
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
