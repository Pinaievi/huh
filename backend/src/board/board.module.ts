import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module.js";
import { BoardOwnerGuard } from "../shared/guards/board-owner.guard.js";
import { BoardController } from "./controllers/board.controller.js";
import { MembershipController } from "./controllers/membership.controller.js";
import { BoardService } from "./services/board.service.js";
import { MembershipService } from "./services/membership.service.js";

@Module({
  imports: [DatabaseModule],
  controllers: [BoardController, MembershipController],
  providers: [
    BoardService,
    MembershipService,
    BoardOwnerGuard,
  ],
})
export class BoardModule {}
