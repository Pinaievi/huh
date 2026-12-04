ALTER TABLE "boards" ADD COLUMN "code" TEXT;
ALTER TABLE "boards" ADD COLUMN "next_task_number" INTEGER NOT NULL DEFAULT 1;

WITH normalized AS (
  SELECT
    id,
    COALESCE(
      NULLIF(SUBSTRING(UPPER(REGEXP_REPLACE(COALESCE(name, ''), '[^A-Z]', '', 'g')) FROM 1 FOR 3), ''),
      'BRD'
    ) AS base
  FROM "boards"
),
ranked AS (
  SELECT id, base, ROW_NUMBER() OVER (PARTITION BY base ORDER BY id) AS duplicate_number
  FROM normalized
)
UPDATE "boards"
SET "code" = CASE
  WHEN ranked.duplicate_number = 1 THEN ranked.base
  ELSE ranked.base || '-' || SUBSTRING(MD5(ranked.id::TEXT) FROM 1 FOR 4)
END
FROM ranked
WHERE "boards".id = ranked.id;

ALTER TABLE "boards" ALTER COLUMN "code" SET NOT NULL;
CREATE UNIQUE INDEX "boards_code_key" ON "boards"("code");

ALTER TABLE "tasks" ADD COLUMN "issue_number" INTEGER;
WITH numbered AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY board_id ORDER BY id) AS issue_number
  FROM "tasks"
)
UPDATE "tasks"
SET "issue_number" = numbered.issue_number
FROM numbered
WHERE "tasks".id = numbered.id;
ALTER TABLE "tasks" ALTER COLUMN "issue_number" SET NOT NULL;
CREATE UNIQUE INDEX "tasks_board_id_issue_number_key" ON "tasks"("board_id", "issue_number");

UPDATE "boards"
SET "next_task_number" = COALESCE((
  SELECT MAX("issue_number") + 1
  FROM "tasks"
  WHERE "tasks"."board_id" = "boards"."id"
), 1);

CREATE TABLE "board_column_transitions" (
  "id" SERIAL NOT NULL,
  "board_id" INTEGER NOT NULL,
  "from_column_id" INTEGER NOT NULL,
  "to_column_id" INTEGER NOT NULL,
  CONSTRAINT "board_column_transitions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "board_column_transitions_board_id_from_column_id_to_column_id_key"
  ON "board_column_transitions"("board_id", "from_column_id", "to_column_id");
CREATE INDEX "board_column_transitions_board_id_idx"
  ON "board_column_transitions"("board_id");
ALTER TABLE "board_column_transitions"
  ADD CONSTRAINT "board_column_transitions_board_id_fkey"
  FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "board_column_transitions"
  ADD CONSTRAINT "board_column_transitions_from_column_id_fkey"
  FOREIGN KEY ("from_column_id") REFERENCES "board_columns"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "board_column_transitions"
  ADD CONSTRAINT "board_column_transitions_to_column_id_fkey"
  FOREIGN KEY ("to_column_id") REFERENCES "board_columns"("id") ON DELETE CASCADE ON UPDATE CASCADE;
