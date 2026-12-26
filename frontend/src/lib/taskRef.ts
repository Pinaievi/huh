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

/**
 * The board's tasks a commit message names, such as "MAI-12" in "fix login MAI-12", in the order they
 * appear. The same rule the server links commits by: the board code, a dash and the task number.
 */
export function referencedTasks<T extends { issueNumber?: number | null }>(
  message: string | null | undefined,
  boardCode: string | null | undefined,
  tasks: T[],
): T[] {
  if (!message || !boardCode) return [];
  const code = boardCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const numbers = new Set([...message.matchAll(new RegExp(`\\b${code}-(\\d+)\\b`, "gi"))].map((m) => Number(m[1])));
  return [...numbers].flatMap((n) => tasks.filter((task) => task.issueNumber === n));
}
