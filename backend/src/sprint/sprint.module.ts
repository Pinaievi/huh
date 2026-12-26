import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module.js";
import { NotificationModule } from "../notification/notification.module.js";
import { BoardMemberGuard } from "../shared/guards/board-member.guard.js";
import { BoardOwnerGuard } from "../shared/guards/board-owner.guard.js";
import { SprintController } from "./controllers/sprint.controller.js";
import { SprintReminderService } from "./services/sprint-reminder.service.js";
import { SprintService } from "./services/sprint.service.js";

@Module({
  imports: [DatabaseModule, NotificationModule],
  controllers: [SprintController],
  providers: [
    SprintService,
    SprintReminderService,
    BoardMemberGuard,
    BoardOwnerGuard,
  ],
})
export class SprintModule {}
