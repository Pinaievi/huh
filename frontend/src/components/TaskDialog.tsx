import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Member } from "../api/boards";
import type { Sprint } from "../api/sprints";
import type { Column, Task, TaskChanges } from "../api/tasks";
import { errorText } from "../hooks/useBoard";
import { formatEstimate, hoursInputToMinutes, minutesToHoursInput } from "../lib/estimate";

const STATUS_COLOR: Record<Column["kind"], string> = {
  BACKLOG: "var(--color-backlog)",
  IN_PROGRESS: "var(--color-accent)",
  DONE: "var(--color-done)",
  CUSTOM: "var(--color-accent-dim)",
};

interface TaskDialogProps {
  task: Task;
  columns: Column[];
  allTasks: Task[];
  members: Member[];
  sprints: Sprint[];
  isOwner: boolean;
  canEdit: boolean;
  canMove: boolean;
  onClose(): void;
  onSave(task: Task, changes: TaskChanges, assigneeId: number | null | undefined): Promise<void>;
  onMove(taskId: number, columnId: number, position: number): Promise<void>;
}

const nameOf = (user: { username: string | null; email: string }) => user.username ?? user.email;

export function TaskDialog({
  task,
  columns,
  allTasks,
  members,
  sprints,
  isOwner,
  canEdit,
  canMove,
  onClose,
  onSave,
  onMove,
}: TaskDialogProps) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [hours, setHours] = useState("");
  const [sprintValue, setSprintValue] = useState("");
  const [assigneeValue, setAssigneeValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  const columnIndex = columns.findIndex((c) => c.id === task.columnId);
  const column = columns[columnIndex];
  const nextColumn = columns[columnIndex + 1];
  const sprint = sprints.find((s) => s.id === task.sprintId);

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (editing) {
        setEditing(false);
        setError(null);
      } else {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editing, onClose]);

  const startEditing = () => {
    setTitle(task.title ?? "");
    setDescription(task.description ?? "");
    setHours(minutesToHoursInput(task.estimateMinutes));
    setSprintValue(task.sprintId === null ? "" : String(task.sprintId));
    setAssigneeValue(task.assignees[0] ? String(task.assignees[0].userId) : "");
    setError(null);
    setEditing(true);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const newTitle = title.trim();
    if (!newTitle && (task.title ?? "") !== "") {
      setError("Title is required.");
      return;
    }
    const minutes = hoursInputToMinutes(hours);
    if (minutes === undefined) {
      setError("Estimate must be a number of hours, 0 or more.");
      return;
    }

    const changes: TaskChanges = {};
    if (newTitle && newTitle !== (task.title ?? "")) changes.title = newTitle;
    if (description.trim() !== (task.description ?? "").trim()) {
      changes.description = description.trim() === "" ? null : description.trim();
    }
    if (isOwner) {
      if (minutes !== task.estimateMinutes) changes.estimateMinutes = minutes;
      const newSprint = sprintValue === "" ? null : Number(sprintValue);
      if (newSprint !== task.sprintId) changes.sprintId = newSprint;
    }

    const wanted = assigneeValue === "" ? null : Number(assigneeValue);
    const unchanged =
      task.assignees.length === 0 ? wanted === null : task.assignees.length === 1 && task.assignees[0]?.userId === wanted;
    const assigneeChange = canEdit && !unchanged ? wanted : undefined;

    if (Object.keys(changes).length === 0 && assigneeChange === undefined) {
      setEditing(false);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(task, changes, assigneeChange);
      setEditing(false);
    } catch (e) {
      setError(errorText(e, "Could not save the changes."));
    } finally {
      setSaving(false);
    }
  };

  const moveNext = async () => {
    if (!nextColumn) return;
    const count = allTasks.filter((t) => t.columnId === nextColumn.id).length;
    await onMove(task.id, nextColumn.id, count);
  };

  return (
    <div className="task-overlay" onMouseDown={onClose}>
      <div
        ref={dialogRef}
        className="task-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={`Task ${task.id}`}
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="task-dialog-head">
          <span className="mono">#{task.id}</span>
          {column && (
            <span className="status-badge" style={{ background: STATUS_COLOR[column.kind] }}>
              {column.name ?? `Column ${column.id}`}
            </span>
          )}
          <div className="header-spacer" />
          <button className="icon-button" type="button" aria-label="Close" onClick={onClose}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
              <path d="M5 5l14 14M19 5L5 19" />
            </svg>
          </button>
        </div>

        <form className="task-dialog-body" onSubmit={submit}>
          <div className="task-dialog-main">
            {editing ? (
              <>
                <div className="field">
                  <label htmlFor="edit-title">Title</label>
                  <input id="edit-title" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
                </div>
                <div className="field">
                  <label htmlFor="edit-description">Description</label>
                  <textarea
                    id="edit-description"
                    rows={8}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>
              </>
            ) : (
              <>
                <h2>{task.title ?? `Task ${task.id}`}</h2>
                <section>
                  <div className="section-label">Description</div>
                  {task.description ? (
                    <p className="task-description">{task.description}</p>
                  ) : (
                    <p className="muted">No description yet.</p>
                  )}
                </section>
              </>
            )}

            <section>
              <div className="section-label">Comments</div>
              <p className="muted small">Comments are not available yet.</p>
            </section>

            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
          </div>

          <aside className="task-dialog-side">
            <div>
              <div className="side-label">Assignee</div>
              {editing && canEdit ? (
                <select
                  aria-label="Assignee"
                  value={assigneeValue}
                  onChange={(e) => setAssigneeValue(e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {members.map((member) => (
                    <option key={member.userId} value={member.userId}>
                      {nameOf(member.user)}
                    </option>
                  ))}
                </select>
              ) : task.assignees.length === 0 ? (
                <div className="side-value muted">Unassigned</div>
              ) : (
                task.assignees.map((assignment) => (
                  <div key={assignment.id} className="side-value assignee">
                    <span className="avatar">{nameOf(assignment.user).charAt(0).toUpperCase()}</span>
                    {nameOf(assignment.user)}
                  </div>
                ))
              )}
            </div>

            <div>
              <div className="side-label">Estimate</div>
              {editing && isOwner ? (
                <input
                  aria-label="Estimate in hours"
                  inputMode="decimal"
                  placeholder="hours"
                  value={hours}
                  onChange={(e) => setHours(e.target.value)}
                />
              ) : (
                <div className="side-value mono-accent">{formatEstimate(task.estimateMinutes)}</div>
              )}
            </div>

            <div>
              <div className="side-label">Sprint</div>
              {editing && isOwner ? (
                <select
                  aria-label="Sprint"
                  value={sprintValue}
                  onChange={(e) => setSprintValue(e.target.value)}
                >
                  <option value="">No sprint</option>
                  {sprints.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name ?? `Sprint ${s.id}`}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="side-value">{sprint ? (sprint.name ?? `Sprint ${sprint.id}`) : "None"}</div>
              )}
            </div>

            <div>
              <div className="side-label">Commits</div>
              <div className="side-value muted small">Not available yet.</div>
            </div>

            <div className="task-dialog-actions">
              {editing ? (
                <>
                  <button className="button" type="submit" disabled={saving}>
                    {saving ? "Saving…" : "Save"}
                  </button>
                  <button
                    className="button button-secondary"
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      setEditing(false);
                      setError(null);
                    }}
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  {nextColumn && canMove && (
                    <button className="button" type="button" onClick={() => void moveNext()}>
                      Move to {nextColumn.name ?? `column ${nextColumn.id}`}
                    </button>
                  )}
                  {canEdit ? (
                    <button className="button button-secondary" type="button" onClick={startEditing}>
                      Edit
                    </button>
                  ) : (
                    <p className="muted small">Only the board owner can edit tasks.</p>
                  )}
                </>
              )}
            </div>
          </aside>
        </form>
      </div>
    </div>
  );
}
