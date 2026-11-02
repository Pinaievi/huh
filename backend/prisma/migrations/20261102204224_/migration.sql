/*
  Warnings:

  - A unique constraint covering the columns `[board_id,position]` on the table `board_columns` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[column_id,position]` on the table `tasks` will be added. If there are existing duplicate values, this will fail.
  - Made the column `position` on table `board_columns` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "board_columns" ALTER COLUMN "position" SET NOT NULL,
ALTER COLUMN "position" SET DEFAULT 0;

-- CreateIndex
CREATE UNIQUE INDEX "board_columns_board_id_position_key" ON "board_columns"("board_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "tasks_column_id_position_key" ON "tasks"("column_id", "position");
