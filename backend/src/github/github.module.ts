import { Module } from "@nestjs/common";
import { GithubConfig } from "src/config";
import { DatabaseModule } from "src/database/database.module";
import { BoardMemberGuard } from "src/shared/guards/board-member.guard";
import { BoardOwnerGuard } from "src/shared/guards/board-owner.guard";
import { TokenCipher } from "src/shared/services/token-cipher.service";
import { CommitController } from "./controllers/commit.controller.js";
import { GithubWebhookController } from "./controllers/github-webhook.controller.js";
import { RepositoryController } from "./controllers/repository.controller.js";
import { CommitIngestService } from "./services/commit-ingest.service.js";
import { CommitLinkService } from "./services/commit-link.service.js";
import { GithubClient } from "./services/github-client.service.js";
import { GithubSyncService } from "./services/github-sync.service.js";
import { GithubWebhookService } from "./services/github-webhook.service.js";
import { RepositoryService } from "./services/repository.service.js";

@Module({
  imports: [DatabaseModule],
  controllers: [
    RepositoryController,
    CommitController,
    GithubWebhookController,
  ],
  providers: [
    GithubConfig,
    RepositoryService,
    GithubClient,
    TokenCipher,
    CommitIngestService,
    CommitLinkService,
    GithubSyncService,
    GithubWebhookService,
    BoardMemberGuard,
    BoardOwnerGuard,
  ],
})
export class GithubModule {}
