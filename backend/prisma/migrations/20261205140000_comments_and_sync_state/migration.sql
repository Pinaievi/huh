ALTER TYPE "notification_type" ADD VALUE 'TASK_COMMENTED';

ALTER TABLE "git_repositories"
  ADD COLUMN "sync_interval_ms" INTEGER NOT NULL DEFAULT 60000,
  ADD COLUMN "last_webhook_at" TIMESTAMP(3),
  ADD COLUMN "branch_heads" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN "branches_etag" TEXT,
  ADD COLUMN "commit_etags" JSONB NOT NULL DEFAULT '{}';

CREATE TABLE "task_comments" (
  "id" SERIAL NOT NULL,
  "task_id" INTEGER NOT NULL,
  "author_id" INTEGER,
  "body" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "task_comments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "task_comments_task_id_created_at_idx"
  ON "task_comments"("task_id", "created_at");
CREATE INDEX "task_comments_author_id_idx"
  ON "task_comments"("author_id");
ALTER TABLE "task_comments"
  ADD CONSTRAINT "task_comments_task_id_fkey"
  FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "task_comments"
  ADD CONSTRAINT "task_comments_author_id_fkey"
  FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
