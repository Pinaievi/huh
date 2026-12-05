import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Member } from "../api/boards";
import type { Sprint } from "../api/sprints";
import type { Column, Task, TaskChanges } from "../api/tasks";
import { errorText } from "../hooks/useBoard";
import { columnTone, toneStyle, userTone } from "../lib/tone";
import { pickerOrder, sprintOptionLabel } from "../lib/sprints";
import { Icon } from "./Icon";
import { TaskComments } from "./TaskComments";
import { TaskCommits } from "./TaskCommits";
import { taskRef } from "../lib/taskRef";
import { moveAllowed } from "../lib/transitions";
import type { ColumnTransition } from "../lib/transitions";
import { formatEstimate, hoursInputToMinutes, minutesToHoursInput } from "../lib/estimate";
import { deadlineState, formatDeadline, fromDeadlineInputs, toDeadlineInputs } from "../lib/deadline";

interface TaskDialogProps {
  boardId: number;
  boardCode?: string;
  task: Task;
  columns: Column[];
  allTasks: Task[];
  members: Member[];
  sprints: Sprint[];
  isOwner: boolean;
  canEdit: boolean;
  canMove: boolean;
  /** The owner's column rules; empty when every move is allowed. */
  columnRules?: ColumnTransition[];
  onClose(): void;
  onSave(task: Task, changes: TaskChanges, assigneeId: number | null | undefined): Promise<void>;
  onMove(taskId: number, columnId: number, position: number): Promise<void>;
  /** The task's comments were counted again, so its card can show the number. */
  onCommentCount?(taskId: number, count: number): void;
}

const nameOf = (user: { username: string | null; email: string }) => user.username ?? user.email;

export function TaskDialog({
  boardId,
  boardCode,
  task,
  columns,
  allTasks,
  members,
  sprints,
  isOwner,
  canEdit,
  canMove,
  columnRules = [],
  onClose,
  onSave,
  onMove,
  onCommentCount,
}: TaskDialogProps) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [hours, setHours] = useState("");
  const [spentHours, setSpentHours] = useState("");
  const [deadlineDate, setDeadlineDate] = useState("");
  const [deadlineTime, setDeadlineTime] = useState("");
  const [sprintValue, setSprintValue] = useState("");
  const [assigneeValue, setAssigneeValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  const columnIndex = columns.findIndex((c) => c.id === task.columnId);
  const column = columns[columnIndex];
  const nextColumn = columns[columnIndex + 1];
  const columnName = (c: Column) => c.name ?? `Column ${c.id}`;
  const nextAllowed = nextColumn !== undefined && moveAllowed(columnRules, task.columnId, nextColumn.id);
  // When the rules close the way to the next column, the moves they do allow from here.
  const otherMoves = nextAllowed
    ? []
    : columns.filter(
        (c) => c.id !== task.columnId && c.id !== nextColumn?.id && moveAllowed(columnRules, task.columnId, c.id),
      );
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
    setSpentHours(task.spentMinutes > 0 ? minutesToHoursInput(task.spentMinutes) : "");
    const deadline = toDeadlineInputs(task.deadline);
    setDeadlineDate(deadline.date);
    setDeadlineTime(deadline.time);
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

    const spent = hoursInputToMinutes(spentHours);
    if (spent === undefined) {
      setError("Time spent must be a number of hours, 0 or more.");
      return;
    }
    const deadline = fromDeadlineInputs(deadlineDate, deadlineTime);
    if (deadline === undefined) {
      setError("Choose a date for the deadline, or clear the time.");
      return;
    }

    const changes: TaskChanges = {};
    // Compared as typed, so saving something else never rewrites these by rounding them.
    if (canEdit) {
      if ((spent ?? 0) !== task.spentMinutes) changes.spentMinutes = spent ?? 0;
      const before = toDeadlineInputs(task.deadline);
      if (deadlineDate !== before.date || deadlineTime !== before.time) changes.deadline = deadline;
    }
    if (newTitle && newTitle !== (task.title ?? "")) changes.title = newTitle;
    if (description.trim() !== (task.description ?? "").trim()) {
      changes.description = description.trim() === "" ? null : description.trim();
    }
    if (isOwner && minutes !== task.estimateMinutes) changes.estimateMinutes = minutes;
    if (canEdit) {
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

  const moveTo = async (target: Column) => {
    const count = allTasks.filter((t) => t.columnId === target.id).length;
    await onMove(task.id, target.id, count);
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
          <span className="mono" title="Write this code in a commit message to link the commit to the task">
            {taskRef(boardCode, task)}
          </span>
          {column && (
            <span className="status-badge" style={toneStyle(columnTone(column))}>
              {column.name ?? `Column ${column.id}`}
            </span>
          )}
          <div className="header-spacer" />
          <button className="icon-button" type="button" aria-label="Close" onClick={onClose}>
            <Icon name="x" size={18} />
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

            <TaskComments
              boardId={boardId}
              taskId={task.id}
              isOwner={isOwner}
              onCountChange={onCommentCount && ((count) => onCommentCount(task.id, count))}
            />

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
                    <span className="avatar" style={toneStyle(userTone(assignment.user.id))}>
                      {nameOf(assignment.user).charAt(0).toUpperCase()}
                    </span>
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
              <div className="side-label">Time spent</div>
              {editing && canEdit ? (
                <input
                  aria-label="Time spent in hours"
                  inputMode="decimal"
                  placeholder="hours"
                  value={spentHours}
                  onChange={(e) => setSpentHours(e.target.value)}
                />
              ) : (
                <div className="side-value mono-accent">
                  {formatEstimate(task.spentMinutes > 0 ? task.spentMinutes : null)}
                </div>
              )}
            </div>

            <div>
              <div className="side-label">Deadline</div>
              {editing && canEdit ? (
                <>
                  <input
                    type="date"
                    aria-label="Deadline date"
                    min="2000-01-01"
                    max="2100-12-31"
                    value={deadlineDate}
                    onChange={(e) => setDeadlineDate(e.target.value)}
                  />
                  <input
                    type="time"
                    aria-label="Deadline time"
                    value={deadlineTime}
                    onChange={(e) => setDeadlineTime(e.target.value)}
                  />
                  {(deadlineDate || deadlineTime) && (
                    <button
                      className="link-button"
                      type="button"
                      onClick={() => {
                        setDeadlineDate("");
                        setDeadlineTime("");
                      }}
                    >
                      Remove deadline
                    </button>
                  )}
                </>
              ) : (
                <div
                  className="side-value mono-accent deadline"
                  data-state={deadlineState(task.deadline, task.completedAt) ?? undefined}
                >
                  {formatDeadline(task.deadline)}
                  {deadlineState(task.deadline, task.completedAt) === "overdue" && " · overdue"}
                </div>
              )}
            </div>

            <div>
              <div className="side-label">Sprint</div>
              {editing && canEdit ? (
                <select
                  aria-label="Sprint"
                  value={sprintValue}
                  onChange={(e) => setSprintValue(e.target.value)}
                >
                  <option value="">No sprint</option>
                  {pickerOrder(sprints).map((s) => (
                    <option key={s.id} value={s.id}>
                      {sprintOptionLabel(s)}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="side-value">{sprint ? (sprint.name ?? `Sprint ${sprint.id}`) : "None"}</div>
              )}
            </div>

            <div>
              <div className="side-label">Commits</div>
              <TaskCommits boardId={boardId} taskId={task.id} canUnlink={canEdit} />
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
                    <button
                      className="button"
                      type="button"
                      disabled={!nextAllowed}
                      aria-describedby={nextAllowed ? undefined : "move-blocked"}
                      onClick={() => void moveTo(nextColumn)}
                    >
                      Move to {columnName(nextColumn)}
                    </button>
                  )}
                  {nextColumn && canMove && !nextAllowed && column && (
                    <p id="move-blocked" className="muted small move-blocked">
                      Column rules do not allow moving from {columnName(column)} to {columnName(nextColumn)}.
                      {otherMoves.length === 0 && " There is no allowed move from this column."}
                    </p>
                  )}
                  {canMove &&
                    otherMoves.map((target) => (
                      <button
                        key={target.id}
                        className="button button-secondary"
                        type="button"
                        onClick={() => void moveTo(target)}
                      >
                        Move to {columnName(target)}
                      </button>
                    ))}
                  {canEdit ? (
                    <button className="button button-secondary" type="button" onClick={startEditing}>
                      Edit
                    </button>
                  ) : (
                    <p className="muted small">You can edit only the tasks you created.</p>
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
