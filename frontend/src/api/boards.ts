import { api } from "./client";

export interface Board {
  id: number;
  name: string | null;
  allowEditOthers: boolean;
}

export interface Member {
  id: number;
  userId: number;
  role: "OWNER" | "MEMBER";
  user: { id: number; username: string | null; email: string };
}

export const listBoards = () => api<Board[]>("GET", "/boards");

export const getBoard = (boardId: number) => api<Board>("GET", `/boards/${boardId}`);

export const createBoard = (name: string) => api<Board>("POST", "/boards", { name });

export const listMembers = (boardId: number) =>
  api<Member[]>("GET", `/boards/${boardId}/members`);
