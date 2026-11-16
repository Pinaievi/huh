import { useEffect, useState } from "react";
import { listTaskCommits, unlinkCommit } from "../api/github";
import type { Commit } from "../api/github";
import { errorText } from "../hooks/useBoard";
import { firstLine, shortSha } from "../lib/git";
import { Icon } from "./Icon";

interface TaskCommitsProps {
  boardId: number;
  taskId: number;
  canUnlink: boolean;
}

export function TaskCommits({ boardId, taskId, canUnlink }: TaskCommitsProps) {
  const [commits, setCommits] = useState<Commit[] | null>(null);
  const [error, setError] = useState<string | null>(null);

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
              <span className="mono">{shortSha(commit.sha)}</span>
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
