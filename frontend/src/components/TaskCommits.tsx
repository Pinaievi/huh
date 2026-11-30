import { useEffect, useState } from "react";
import { listRepositories, listTaskCommits, unlinkCommit } from "../api/github";
import type { Commit, Repository } from "../api/github";
import { errorText } from "../hooks/useBoard";
import { firstLine, shortSha } from "../lib/git";
import { CommitSha } from "./CommitSha";
import { Icon } from "./Icon";

interface TaskCommitsProps {
  boardId: number;
  taskId: number;
  canUnlink: boolean;
}

export function TaskCommits({ boardId, taskId, canUnlink }: TaskCommitsProps) {
  const [commits, setCommits] = useState<Commit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [repositories, setRepositories] = useState<Repository[]>([]);

  useEffect(() => {
    let cancelled = false;
    // Only needed for the links to GitHub: without them the commits are still listed.
    listRepositories(boardId)
      .then((data) => {
        if (!cancelled) setRepositories(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [boardId]);

  useEffect(() => {
    let cancelled = false;
    listTaskCommits(boardId, taskId)
      .then((data) => {
        if (!cancelled) setCommits(data);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(errorText(e, "Could not load the commits."));
        setCommits([]);
      });
    return () => {
      cancelled = true;
    };
  }, [boardId, taskId]);

  const unlink = async (commit: Commit) => {
    setError(null);
    try {
      await unlinkCommit(boardId, commit.id, taskId);
      setCommits((current) => current?.filter((item) => item.id !== commit.id) ?? null);
    } catch (e) {
      setError(errorText(e, "Could not unlink the commit."));
    }
  };

  if (commits === null) return <div className="side-value muted small">Loading…</div>;

  return (
    <>
      {commits.length === 0 && !error && <div className="side-value muted small">No linked commits</div>}
      {commits.length > 0 && (
        <ul className="task-commits">
          {commits.map((commit) => (
            <li key={commit.id} data-commit-id={commit.id}>
              <CommitSha
                sha={commit.sha}
                repository={repositories.find((repository) => repository.id === commit.repositoryId)}
              />
              <span className="task-commit-message" title={commit.message ?? undefined}>
                {firstLine(commit.message)}
              </span>
              {canUnlink && (
                <button
                  className="member-remove"
                  type="button"
                  aria-label={`Unlink commit ${shortSha(commit.sha)}`}
                  onClick={() => void unlink(commit)}
                >
                  <Icon name="x" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
