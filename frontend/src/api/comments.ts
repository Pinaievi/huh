import { api } from "./client";

export interface TaskComment {
  id: number;
  taskId: number;
  /** Null once the author's account is deleted; the comment stays. */
  authorId: number | null;
  body: string;
  createdAt: string;
  updatedAt: string;
  author: { id: number; username: string | null; email: string } | null;
}

const path = (boardId: number, taskId: number) => `/boards/${boardId}/tasks/${taskId}/comments`;

export const listComments = (boardId: number, taskId: number) =>
  api<TaskComment[]>("GET", path(boardId, taskId));

export const createComment = (boardId: number, taskId: number, body: string) =>
  api<TaskComment>("POST", path(boardId, taskId), { body });

export const updateComment = (boardId: number, taskId: number, commentId: number, body: string) =>
  api<TaskComment>("PATCH", `${path(boardId, taskId)}/${commentId}`, { body });

export const deleteComment = (boardId: number, taskId: number, commentId: number) =>
  api("DELETE", `${path(boardId, taskId)}/${commentId}`);
