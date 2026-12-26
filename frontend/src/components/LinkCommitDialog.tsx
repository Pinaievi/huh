import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { Commit } from "../api/github";
import type { Task } from "../api/tasks";
import { firstLine, shortSha } from "../lib/git";
import { taskRef } from "../lib/taskRef";

interface LinkCommitDialogProps {
  commit: Commit;
  boardCode: string;
  tasks: Task[];
  onLink(taskId: number): Promise<string | null>;
  onClose(): void;
}

export function LinkCommitDialog({ commit, boardCode, tasks, onLink, onClose }: LinkCommitDialogProps) {
  const [taskId, setTaskId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sorted = useMemo(() => [...tasks].sort((a, b) => b.id - a.id), [tasks]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (taskId === "") return;
    setBusy(true);
    setError(null);
    const failure = await onLink(Number(taskId));
    if (failure) {
      setError(failure);
      setBusy(false);
    } else {
      onClose();
    }
  };

  return (
    <div className="overlay" onMouseDown={onClose}>
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Link commit to a task"
        onSubmit={submit}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2>Link to a task</h2>
        <p className="muted small">
          <span className="mono">{shortSha(commit.sha)}</span> {firstLine(commit.message)}
        </p>

        <div className="field">
          <label htmlFor="link-task">Task</label>
          <select id="link-task" value={taskId} onChange={(e) => setTaskId(e.target.value)} autoFocus>
            <option value="">Choose a task…</option>
            {sorted.map((task) => (
              <option key={task.id} value={task.id}>
                {taskRef(boardCode, task)} {task.title ?? `Task ${task.id}`}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <div className="dialog-actions">
          <button className="button button-secondary" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="button" type="submit" disabled={busy || taskId === ""}>
            Link commit
          </button>
        </div>
      </form>
    </div>
  );
}
