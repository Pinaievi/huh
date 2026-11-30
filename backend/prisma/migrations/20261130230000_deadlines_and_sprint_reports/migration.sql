-- AlterEnum
ALTER TYPE "notification_type" ADD VALUE 'TASK_DEADLINE_SOON';
ALTER TYPE "notification_type" ADD VALUE 'TASK_OVERDUE';
ALTER TYPE "notification_type" ADD VALUE 'SPRINT_ENDING_SOON';

-- AlterTable
ALTER TABLE "tasks" ADD COLUMN "deadline" TIMESTAMP(3),
ADD COLUMN "deadline_soon_sent_at" TIMESTAMP(3),
ADD COLUMN "overdue_sent_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "sprints" ADD COLUMN "ending_soon_sent_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "tasks_deadline_idx" ON "tasks"("deadline");

-- CreateIndex
CREATE INDEX "sprints_status_end_date_idx" ON "sprints"("status", "end_date");

-- CreateTable
CREATE TABLE "sprint_reports" (
    "id" SERIAL NOT NULL,
    "sprint_id" INTEGER NOT NULL,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sprint_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sprint_reports_sprint_id_key" ON "sprint_reports"("sprint_id");

-- AddForeignKey
ALTER TABLE "sprint_reports" ADD CONSTRAINT "sprint_reports_sprint_id_fkey" FOREIGN KEY ("sprint_id") REFERENCES "sprints"("id") ON DELETE CASCADE ON UPDATE CASCADE;
