import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Column } from "../api/tasks";
import { errorText } from "../hooks/useBoard";

interface NewTaskDialogProps {
  columns: Column[];
  /** The running sprint the task joins, or `null` when there is none. */
  sprintName: string | null;
  onCreate(columnId: number, title: string): Promise<void>;
  onClose(): void;
}

export function NewTaskDialog({ columns, sprintName, onCreate, onClose }: NewTaskDialogProps) {
  const [title, setTitle] = useState("");
  const [columnId, setColumnId] = useState<number | undefined>(columns[0]?.id);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    titleRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim() || columnId === undefined) return;
    setSaving(true);
    setError(null);
    try {
      await onCreate(columnId, title.trim());
      onClose();
    } catch (e) {
      setError(errorText(e, "Could not add the task."));
      setSaving(false);
    }
  };

  return (
    <div className="overlay" onMouseDown={onClose}>
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label="New task"
        onSubmit={submit}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2>New task</h2>

        <div className="field">
          <label htmlFor="new-task-title">Title</label>
          <input
            id="new-task-title"
            ref={titleRef}
            placeholder="What needs to be done?"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="new-task-column">Column</label>
          <select
            id="new-task-column"
            value={columnId}
            onChange={(e) => setColumnId(Number(e.target.value))}
          >
            {columns.map((column) => (
              <option key={column.id} value={column.id}>
                {column.name ?? `Column ${column.id}`}
              </option>
            ))}
          </select>
        </div>

        <p className="muted small">
          {sprintName
            ? `It joins the active sprint, ${sprintName}.`
            : "There is no active sprint, so the task goes to the list without a sprint."}
        </p>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <div className="dialog-actions">
          <button className="button button-secondary" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="button" type="submit" disabled={saving || !title.trim()}>
            Add task
          </button>
        </div>
      </form>
    </div>
  );
}
