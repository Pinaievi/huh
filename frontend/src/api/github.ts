import { api } from "./client";

export type RepositoryStatus = "ACTIVE" | "ERROR";

export interface Repository {
  id: number;
  boardId: number;
  url: string;
  owner: string;
  name: string;
  defaultBranch: string | null;
  status: RepositoryStatus;
  lastSyncError: string | null;
  lastSyncedAt: string | null;
}

export interface Commit {
  id: number;
  repositoryId: number;
  sha: string;
  message: string | null;
  authorName: string | null;
  authorUserId: number | null;
  committedAt: string | null;
  /** The tasks the commit is linked to; only in the commit list of a repository. */
  links?: { taskId: number }[];
}

export const listRepositories = (boardId: number) =>
  api<Repository[]>("GET", `/boards/${boardId}/repositories`);

export const connectRepository = (boardId: number, input: { url: string; accessToken: string }) =>
  api<Repository>("POST", `/boards/${boardId}/repositories`, input);

export const updateRepositoryToken = (boardId: number, repositoryId: number, accessToken: string) =>
  api<Repository>("PATCH", `/boards/${boardId}/repositories/${repositoryId}`, { accessToken });

export const removeRepository = (boardId: number, repositoryId: number) =>
  api("DELETE", `/boards/${boardId}/repositories/${repositoryId}`);

export const listCommits = (
  boardId: number,
  repositoryId: number,
  options: { unlinked: boolean; limit: number; offset: number },
) => {
  const query = new URLSearchParams({
    limit: String(options.limit),
    offset: String(options.offset),
  });
  if (options.unlinked) query.set("unlinked", "true");
  return api<Commit[]>("GET", `/boards/${boardId}/repositories/${repositoryId}/commits?${query}`);
};

export const listTaskCommits = (boardId: number, taskId: number) =>
  api<Commit[]>("GET", `/boards/${boardId}/tasks/${taskId}/commits`);

export const linkCommit = (boardId: number, commitId: number, taskId: number) =>
  api("POST", `/boards/${boardId}/commits/${commitId}/tasks`, { taskId });

export const unlinkCommit = (boardId: number, commitId: number, taskId: number) =>
  api("DELETE", `/boards/${boardId}/commits/${commitId}/tasks/${taskId}`);

const COMMIT_PAGE = 100;

/** How many commits the board's repositories hold, counted page by page and stopped at `cap`. */
export async function countCommits(boardId: number, cap = 1000): Promise<{ count: number; capped: boolean }> {
  const repositories = await listRepositories(boardId);
  let count = 0;
  for (const repository of repositories) {
    for (let offset = 0; count < cap; offset += COMMIT_PAGE) {
      const page = await listCommits(boardId, repository.id, { unlinked: false, limit: COMMIT_PAGE, offset });
      count += page.length;
      if (page.length < COMMIT_PAGE) break;
    }
    if (count >= cap) break;
  }
  return { count: Math.min(count, cap), capped: count >= cap };
}
