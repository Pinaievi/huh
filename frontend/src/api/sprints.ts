import { api } from "./client";

export interface Sprint {
  id: number;
  name: string | null;
  status: "PLANNED" | "ACTIVE" | "COMPLETED";
}

export const listSprints = (boardId: number) => api<Sprint[]>("GET", `/boards/${boardId}/sprints`);
