interface Positioned {
  id: number;
  columnId: number;
  position: number;
}

export function sortedByPosition<T extends Positioned>(tasks: T[], columnId: number): T[] {
  return tasks.filter((task) => task.columnId === columnId).sort((a, b) => a.position - b.position);
}

export function moveTask<T extends Positioned>(
  tasks: T[],
  taskId: number,
  columnId: number,
  position: number,
): T[] {
  const moving = tasks.find((task) => task.id === taskId);
  if (!moving) return tasks;

  const target = sortedByPosition(tasks, columnId).filter((task) => task.id !== taskId);
  const index = Math.min(Math.max(position, 0), target.length);
  target.splice(index, 0, { ...moving, columnId });

  const renumbered = new Map<number, T>();
  target.forEach((task, i) => renumbered.set(task.id, { ...task, position: i }));

  if (moving.columnId !== columnId) {
    sortedByPosition(tasks, moving.columnId)
      .filter((task) => task.id !== taskId)
      .forEach((task, i) => renumbered.set(task.id, { ...task, position: i }));
  }

  return tasks.map((task) => renumbered.get(task.id) ?? task);
}
