import { api } from "./client";
import type { Column } from "./tasks";

export const createColumn = (boardId: number, name: string) =>
  api<Column>("POST", `/boards/${boardId}/columns`, { name });

export const renameColumn = (boardId: number, columnId: number, name: string) =>
  api<Column>("PATCH", `/boards/${boardId}/columns/${columnId}`, { name });

export const moveColumnTo = (boardId: number, columnId: number, position: number) =>
  api<Column>("PATCH", `/boards/${boardId}/columns/${columnId}`, { position });

export const deleteColumn = (boardId: number, columnId: number) =>
  api("DELETE", `/boards/${boardId}/columns/${columnId}`);
