import { api } from "./client";
import type { ColumnTransition } from "../lib/transitions";

export interface Column {
  id: number;
  name: string | null;
  kind: "BACKLOG" | "IN_PROGRESS" | "DONE" | "CUSTOM";
  position: number;
}

export interface Assignee {
  id: number;
  userId: number;
  user: { id: number; username: string | null; email: string };
}

export interface Task {
  id: number;
  /** The task's number on its board; with the board code it makes "MAI-3". */
  issueNumber: number;
  columnId: number;
  creatorId: number;
  sprintId: number | null;
  title: string | null;
  description: string | null;
  estimateMinutes: number | null;
  spentMinutes: number;
  /** UTC date and time, or null without a deadline. */
  deadline: string | null;
  createdAt: string;
  /** Set by the server while the task is in a Done column. */
  completedAt: string | null;
  position: number;
  assignees: Assignee[];
  /** How many comments the task has; missing from servers without comments. */
  _count?: { comments: number };
}

export type TaskChanges = {
  title?: string;
  description?: string | null;
  estimateMinutes?: number | null;
  spentMinutes?: number;
  deadline?: string | null;
  sprintId?: number | null;
};

export const listColumns = (boardId: number) =>
  api<Column[]>("GET", `/boards/${boardId}/columns`);

export const listTransitions = (boardId: number) =>
  api<ColumnTransition[]>("GET", `/boards/${boardId}/columns/transitions`);

export const createTransition = (boardId: number, fromColumnId: number, toColumnId: number) =>
  api<ColumnTransition>("POST", `/boards/${boardId}/columns/transitions`, { fromColumnId, toColumnId });

export const deleteTransition = (boardId: number, transitionId: number) =>
  api("DELETE", `/boards/${boardId}/columns/transitions/${transitionId}`);

export const listTasks = (boardId: number) => api<Task[]>("GET", `/boards/${boardId}/tasks`);

export const createTask = (boardId: number, input: { columnId: number; title: string; sprintId?: number }) =>
  api<Task>("POST", `/boards/${boardId}/tasks`, input);

export const updateTask = (boardId: number, taskId: number, changes: TaskChanges) =>
  api<Task>("PATCH", `/boards/${boardId}/tasks/${taskId}`, changes);

export const moveTaskTo = (
  boardId: number,
  taskId: number,
  input: { columnId: number; position: number },
) => api<Task>("PATCH", `/boards/${boardId}/tasks/${taskId}`, input);

export const deleteTask = (boardId: number, taskId: number) =>
  api("DELETE", `/boards/${boardId}/tasks/${taskId}`);

export const assignTask = (boardId: number, taskId: number, userId: number) =>
  api("POST", `/boards/${boardId}/tasks/${taskId}/assignments`, { userId });

export const unassignTask = (boardId: number, taskId: number, assignmentId: number) =>
  api("DELETE", `/boards/${boardId}/tasks/${taskId}/assignments/${assignmentId}`);
