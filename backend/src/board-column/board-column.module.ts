import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module.js";
import { BoardMemberGuard } from "../shared/guards/board-member.guard.js";
import { BoardOwnerGuard } from "../shared/guards/board-owner.guard.js";
import { BoardColumnController } from "./controllers/board-column.controller.js";
import { BoardColumnService } from "./services/board-column.service.js";

@Module({
  imports: [DatabaseModule],
  controllers: [BoardColumnController],
  providers: [
    BoardColumnService,
    BoardMemberGuard,
    BoardOwnerGuard,
  ],
})
export class BoardColumnModule {}
