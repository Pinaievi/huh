import { listBoards } from "../api/boards";
import { listSprints } from "../api/sprints";
import { listTasks } from "../api/tasks";
import type { BoardIndex } from "../lib/notifications";

/**
 * Finds out which board each task and sprint belongs to, for every board the user can open.
 * Notifications only carry a task or sprint id, so this is how the site knows where to go.
 * A board that fails to load is skipped; the rest still work.
 */
export async function loadBoardIndex(): Promise<BoardIndex> {
  const index: BoardIndex = { tasks: new Map(), sprints: new Map() };
  const boards = await listBoards();
  await Promise.all(
    boards.map(async (board) => {
      const [tasks, sprints] = await Promise.allSettled([listTasks(board.id), listSprints(board.id)]);
      if (tasks.status === "fulfilled") for (const task of tasks.value) index.tasks.set(task.id, board.id);
      if (sprints.status === "fulfilled") for (const sprint of sprints.value) index.sprints.set(sprint.id, board.id);
    }),
  );
  return index;
}
