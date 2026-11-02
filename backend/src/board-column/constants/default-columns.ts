import { BoardColumnKind } from "@prisma/client";

export const DEFAULT_BOARD_COLUMNS = [
  {
    name: "Backlog",
    kind: BoardColumnKind.BACKLOG,
    position: 0,
  },
  {
    name: "In progress",
    kind: BoardColumnKind.IN_PROGRESS,
    position: 1,
  },
  {
    name: "Done",
    kind: BoardColumnKind.DONE,
    position: 2,
  },
] as const;
