import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module.js";
import { NotificationModule } from "../notification/notification.module.js";
import { BoardMemberGuard } from "../shared/guards/board-member.guard.js";
import { BoardOwnerGuard } from "../shared/guards/board-owner.guard.js";
import { TaskController } from "./controllers/task.controller.js";
import { TaskCommentController } from "./controllers/task-comment.controller.js";
import { DeadlineReminderService } from "./services/deadline-reminder.service.js";
import { TaskCommentService } from "./services/task-comment.service.js";
import { TaskService } from "./services/task.service.js";

@Module({
  imports: [DatabaseModule, NotificationModule],
  controllers: [TaskController, TaskCommentController],
  providers: [
    TaskService,
    TaskCommentService,
    DeadlineReminderService,
    BoardMemberGuard,
    BoardOwnerGuard,
  ],
})
export class TaskModule {}
