import { api } from "./client";

export type SprintStatus = "PLANNED" | "ACTIVE" | "COMPLETED";

export interface Sprint {
  id: number;
  name: string | null;
  startDate: string | null;
  endDate: string | null;
  status: SprintStatus;
}

export type SprintInput = {
  name?: string;
  startDate?: string | null;
  endDate?: string | null;
  status?: SprintStatus;
};

export const listSprints = (boardId: number) => api<Sprint[]>("GET", `/boards/${boardId}/sprints`);

export const createSprint = (boardId: number, input: SprintInput) =>
  api<Sprint>("POST", `/boards/${boardId}/sprints`, input);

export const updateSprint = (boardId: number, sprintId: number, changes: SprintInput) =>
  api<Sprint>("PATCH", `/boards/${boardId}/sprints/${sprintId}`, changes);

export const deleteSprint = (boardId: number, sprintId: number) =>
  api("DELETE", `/boards/${boardId}/sprints/${sprintId}`);
