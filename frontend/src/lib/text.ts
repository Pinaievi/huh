/** "1 task", "3 tasks". Only for regular plurals that just add an "s". */
export const countOf = (count: number, noun: string): string => `${count} ${noun}${count === 1 ? "" : "s"}`;

export const boardLabel = (board: { id: number; name: string | null }): string =>
  board.name?.trim() ? board.name : `Board ${board.id}`;
