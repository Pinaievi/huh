import { Module } from "@nestjs/common";
import { TerminusModule } from "@nestjs/terminus";
import { HealthController } from "./health.controller.js";
import { HealthService } from "./health.service.js";
import { DatabaseModule } from "../database/database.module.js";

@Module({
  imports: [
    TerminusModule.forRoot({
      logger: false,
    }),
    DatabaseModule,
  ],
  controllers: [HealthController],
  providers: [HealthService],
})
export class HealthModule {}
