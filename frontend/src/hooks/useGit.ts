import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "../api/client";
import {
  connectRepository,
  linkCommit,
  listCommits,
  listRepositories,
  removeRepository,
  updateRepositoryToken,
} from "../api/github";
import type { Commit, Repository } from "../api/github";
import { findUnlinked } from "../lib/git";
import { errorText } from "./useBoard";

const PAGE_SIZE = 30;

/** A commit of the Git page; `linked` says it already belongs to a task, `links` to which ones. */
export type ListedCommit = Commit & { linked: boolean };

const gitError = (error: unknown, fallback: string): string =>
  error instanceof ApiError && error.status === 503
    ? "GitHub integration is not configured on the server."
    : errorText(error, fallback);

export function useGit(boardId: number) {
  const [repositories, setRepositories] = useState<Repository[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [unlinkedOnly, setUnlinkedOnly] = useState(false);
  const [commits, setCommits] = useState<ListedCommit[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [commitsLoading, setCommitsLoading] = useState(false);
  const [commitsError, setCommitsError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const latestRequest = useRef(0);

  const loadRepositories = useCallback(async () => {
    try {
      const data = await listRepositories(boardId);
      setRepositories(data);
      setLoadError(null);
      setSelectedId((current) =>
        current !== null && data.some((repo) => repo.id === current)
          ? current
          : (data.find((repo) => repo.status === "ACTIVE") ?? data[0])?.id ?? null,
      );
    } catch (e) {
      setLoadError(gitError(e, "Could not load the repositories."));
      setRepositories((current) => current ?? []);
    }
  }, [boardId]);

  useEffect(() => {
    void loadRepositories();
  }, [loadRepositories]);

  const fetchCommits = useCallback(
    async (repositoryId: number, unlinked: boolean, offset: number) => {
      const request = ++latestRequest.current;
      setCommitsLoading(true);
      setCommitsError(null);
      try {
        const loaded = await listCommits(boardId, repositoryId, { unlinked, limit: PAGE_SIZE, offset });
        // With the filter on, every commit is unlinked. A server that sends the links needs no lookup;
        // an older one is asked which commits are unlinked. If that fails, the commits are still shown,
        // only without the mark.
        const free =
          unlinked || loaded.every((commit) => commit.links)
            ? null
          : await findUnlinked(loaded, (from, limit) =>
              listCommits(boardId, repositoryId, { unlinked: true, limit, offset: from }),
            ).catch(() => null);
        if (request !== latestRequest.current) return;
        const page = loaded.map((commit) => ({
          ...commit,
          linked: commit.links ? commit.links.length > 0 : free !== null && !free.has(commit.id),
        }));
        setCommits((current) => {
          if (offset === 0) return page;
          const known = new Set(current.map((commit) => commit.id));
          return [...current, ...page.filter((commit) => !known.has(commit.id))];
        });
        setHasMore(page.length === PAGE_SIZE);
      } catch (e) {
        if (request !== latestRequest.current) return;
        setCommitsError(gitError(e, "Could not load the commits."));
        if (offset === 0) {
          setCommits([]);
          setHasMore(false);
        }
      } finally {
        if (request === latestRequest.current) setCommitsLoading(false);
      }
    },
    [boardId],
  );

  useEffect(() => {
    if (selectedId === null) {
      latestRequest.current += 1;
      setCommits([]);
      setHasMore(false);
      setCommitsLoading(false);
      setCommitsError(null);
      return;
    }
    void fetchCommits(selectedId, unlinkedOnly, 0);
  }, [selectedId, unlinkedOnly, fetchCommits]);

  const loadMore = useCallback(() => {
    if (selectedId === null || commitsLoading) return;
    void fetchCommits(selectedId, unlinkedOnly, commits.length);
  }, [selectedId, unlinkedOnly, commits.length, commitsLoading, fetchCommits]);

  const refreshCommits = useCallback(() => {
    if (selectedId !== null) void fetchCommits(selectedId, unlinkedOnly, 0);
  }, [selectedId, unlinkedOnly, fetchCommits]);

  const connect = useCallback(
    async (url: string, accessToken: string): Promise<string | null> => {
      try {
        const repository = await connectRepository(boardId, { url: url.trim(), accessToken });
        await loadRepositories();
        setSelectedId(repository.id);
        return null;
      } catch (e) {
        return gitError(e, "Could not connect the repository.");
      }
    },
    [boardId, loadRepositories],
  );

  const updateToken = useCallback(
    async (repository: Repository, accessToken: string): Promise<string | null> => {
      try {
        await updateRepositoryToken(boardId, repository.id, accessToken);
        await loadRepositories();
        return null;
      } catch (e) {
        return gitError(e, "Could not update the token.");
      }
    },
    [boardId, loadRepositories],
  );

  const disconnect = useCallback(
    async (repository: Repository) => {
      setActionError(null);
      try {
        await removeRepository(boardId, repository.id);
      } catch (e) {
        setActionError(gitError(e, "Could not disconnect the repository."));
      }
      await loadRepositories();
    },
    [boardId, loadRepositories],
  );

  const link = useCallback(
    async (commit: Commit, taskId: number): Promise<string | null> => {
      try {
        await linkCommit(boardId, commit.id, taskId);
        setCommits((current) =>
          unlinkedOnly
            ? current.filter((item) => item.id !== commit.id)
            : current.map((item) =>
                item.id === commit.id
                  ? { ...item, linked: true, links: [...(item.links ?? []), { taskId }] }
                  : item,
              ),
        );
        return null;
      } catch (e) {
        return gitError(e, "Could not link the commit.");
      }
    },
    [boardId, unlinkedOnly],
  );

  const selected = repositories?.find((repo) => repo.id === selectedId) ?? null;

  return {
    repositories,
    loadError,
    actionError,
    selected,
    select: setSelectedId,
    unlinkedOnly,
    setUnlinkedOnly,
    commits,
    hasMore,
    commitsLoading,
    commitsError,
    loadMore,
    refreshCommits,
    connect,
    updateToken,
    disconnect,
    link,
  };
}
