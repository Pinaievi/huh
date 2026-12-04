/**
 * How a task is named in commit messages, e.g. "MAI-3": the board's code and the task's number
 * on that board. Falls back to "#id" when the server has not sent the two yet.
 */
export function taskRef(boardCode: string | null | undefined, task: { id: number; issueNumber?: number | null }): string {
  return boardCode && task.issueNumber ? `${boardCode}-${task.issueNumber}` : `#${task.id}`;
}

/** Whether a search text finds a task by its title or its code ("mai-3", "MAI-3"). */
export function matchesTask(
  task: { id: number; issueNumber?: number | null; title: string | null },
  boardCode: string | null | undefined,
  needle: string,
): boolean {
  const text = needle.trim().toLowerCase();
  if (!text) return true;
  return (task.title ?? "").toLowerCase().includes(text) || taskRef(boardCode, task).toLowerCase() === text;
}
