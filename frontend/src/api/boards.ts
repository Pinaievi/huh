import { api } from "./client";

export interface Board {
  id: number;
  name: string | null;
  /** Short code that starts every task code of the board, e.g. "MAI" in "MAI-3". */
  code: string;
  allowEditOthers: boolean;
  createdAt: string;
}

export interface Member {
  id: number;
  userId: number;
  role: "OWNER" | "MEMBER";
  user: { id: number; username: string | null; email: string };
}

export const listBoards = () => api<Board[]>("GET", "/boards");

export const getBoard = (boardId: number) => api<Board>("GET", `/boards/${boardId}`);

export const updateBoard = (boardId: number, changes: { allowEditOthers?: boolean }) =>
  api<Board>("PATCH", `/boards/${boardId}`, changes);

export const createBoard = (name: string) => api<Board>("POST", "/boards", { name });

export const listMembers = (boardId: number) =>
  api<Member[]>("GET", `/boards/${boardId}/members`);

export const addMemberByEmail = (boardId: number, email: string) =>
  api<Member>("POST", `/boards/${boardId}/members`, { email });

export const updateMemberRole = (boardId: number, memberId: number, role: Member["role"]) =>
  api<Member>("PATCH", `/boards/${boardId}/members/${memberId}`, { role });

export const removeMember = (boardId: number, memberId: number) =>
  api("DELETE", `/boards/${boardId}/members/${memberId}`);
