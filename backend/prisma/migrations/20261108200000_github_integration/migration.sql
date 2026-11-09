-- Commits move to git_commits. task_commits becomes the optional task link.
DROP TABLE "task_commits";

-- Existing repository rows have no token or GitHub id, so they cannot be synced.
DELETE FROM "git_repositories";

-- CreateEnum
CREATE TYPE "git_repository_status" AS ENUM ('ACTIVE', 'ERROR');

-- AlterTable
ALTER TABLE "git_repositories"
ALTER COLUMN "url" SET NOT NULL,
ALTER COLUMN "webhook_secret" SET NOT NULL,
ADD COLUMN "owner" TEXT NOT NULL,
ADD COLUMN "name" TEXT NOT NULL,
ADD COLUMN "github_repo_id" INTEGER NOT NULL,
ADD COLUMN "default_branch" TEXT,
ADD COLUMN "access_token_enc" TEXT NOT NULL,
ADD COLUMN "webhook_id" INTEGER,
ADD COLUMN "status" "git_repository_status" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN "synced_until" TIMESTAMP(3) NOT NULL,
ADD COLUMN "next_sync_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "sync_attempt" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "last_sync_error" TEXT,
ADD COLUMN "last_synced_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "git_commits" (
    "id" SERIAL NOT NULL,
    "repository_id" INTEGER NOT NULL,
    "sha" TEXT NOT NULL,
    "message" TEXT,
    "author_name" TEXT,
    "author_user_id" INTEGER,
    "committed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "git_commits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_commits" (
    "id" SERIAL NOT NULL,
    "commit_id" INTEGER NOT NULL,
    "task_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_commits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "git_repositories_board_id_github_repo_id_key" ON "git_repositories"("board_id", "github_repo_id");

-- CreateIndex
CREATE INDEX "git_repositories_github_repo_id_idx" ON "git_repositories"("github_repo_id");

-- CreateIndex
CREATE INDEX "git_repositories_status_next_sync_at_idx" ON "git_repositories"("status", "next_sync_at");

-- CreateIndex
CREATE UNIQUE INDEX "git_commits_repository_id_sha_key" ON "git_commits"("repository_id", "sha");

-- CreateIndex
CREATE INDEX "git_commits_author_user_id_idx" ON "git_commits"("author_user_id");

-- CreateIndex
CREATE INDEX "task_commits_task_id_idx" ON "task_commits"("task_id");

-- CreateIndex
CREATE UNIQUE INDEX "task_commits_commit_id_task_id_key" ON "task_commits"("commit_id", "task_id");

-- AddForeignKey
ALTER TABLE "git_commits" ADD CONSTRAINT "git_commits_repository_id_fkey" FOREIGN KEY ("repository_id") REFERENCES "git_repositories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "git_commits" ADD CONSTRAINT "git_commits_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_commits" ADD CONSTRAINT "task_commits_commit_id_fkey" FOREIGN KEY ("commit_id") REFERENCES "git_commits"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_commits" ADD CONSTRAINT "task_commits_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
