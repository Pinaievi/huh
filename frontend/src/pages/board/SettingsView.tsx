import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { TextField } from "../../components/TextField";
import { TypedConfirmDialog } from "../../components/TypedConfirmDialog";
import { useBoardContext } from "../../hooks/useBoard";
import { memberSince } from "../../lib/profile";
import { boardLabel, countOf } from "../../lib/text";

export function SettingsView() {
  const { board, isOwner, members, allTasks, columns, sprints, renameBoard, deleteBoard } = useBoardContext();
  const navigate = useNavigate();
  const label = boardLabel(board);
  const [name, setName] = useState(board.name ?? "");
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const dirty = name.trim() !== (board.name ?? "");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setNameError("Enter a board name");
      return;
    }
    if (!dirty) return;
    setNameError(null);
    setError(null);
    setSaved(false);
    setBusy(true);
    const failure = await renameBoard(name.trim());
    setBusy(false);
    if (failure) setError(failure);
    else setSaved(true);
  };

  if (!isOwner) {
    return (
      <div className="profile-main">
        <div>
          <div className="eyebrow">{label}</div>
          <h1 className="page-title">Settings</h1>
        </div>
        <p className="muted">Only the board owner can change the board settings.</p>
      </div>
    );
  }

  return (
    <div className="profile-layout">
      <div className="profile-main">
        <div>
          <div className="eyebrow">{label}</div>
          <h1 className="page-title">Settings</h1>
        </div>

        <section className="profile-card" aria-label="General">
          <div>
            <h2>General</h2>
            <p className="muted small">The name appears in your list of boards and at the top of the board.</p>
          </div>
          <form className="profile-form" onSubmit={submit} noValidate>
            <TextField
              label="Board name"
              value={name}
              error={nameError ?? undefined}
              onChange={(e) => {
                setName(e.target.value);
                setSaved(false);
              }}
            />
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <div className="profile-actions">
              <button className="button" type="submit" disabled={busy || !dirty}>
                {busy ? "Saving…" : "Save name"}
              </button>
              {saved && !dirty && (
                <span className="profile-saved" role="status">
                  Saved
                </span>
              )}
            </div>
          </form>
        </section>

        <section className="profile-card profile-danger" aria-label="Delete board">
          <div>
            <h2>Delete board</h2>
            <p className="muted small">
              Permanently removes this board with its tasks, columns and sprints. Every member loses access.
            </p>
          </div>
          <div className="profile-actions">
            <button className="button button-secondary button-danger" type="button" onClick={() => setDeleting(true)}>
              Delete board…
            </button>
          </div>
        </section>
      </div>

      <div className="side-column">
        <aside className="roles-panel" aria-label="Board summary">
          <div className="roles-title">Board</div>
          <div className="role-item profile-summary-row">
            <span className="side-label">Created</span>
            <span className="mono">{memberSince(board.createdAt)}</span>
          </div>
          <div className="role-item profile-summary-row">
            <span className="side-label">Members</span>
            <span className="mono">{members.length}</span>
          </div>
          <div className="role-item profile-summary-row">
            <span className="side-label">Tasks</span>
            <span className="mono">{allTasks.length}</span>
          </div>
          <div className="role-item profile-summary-row">
            <span className="side-label">Columns</span>
            <span className="mono">{columns.length}</span>
          </div>
          <div className="role-item profile-summary-row">
            <span className="side-label">Sprints</span>
            <span className="mono">{sprints.length}</span>
          </div>
        </aside>
      </div>

      {deleting && (
        <TypedConfirmDialog
          title="Delete this board?"
          description={`This cannot be undone. It deletes ${countOf(allTasks.length, "task")}, ${countOf(
            columns.length,
            "column",
          )} and ${countOf(sprints.length, "sprint")}, and removes ${countOf(members.length, "member")} from the board.`}
          expected={label}
          confirmLabel="Delete board"
          busyLabel="Deleting…"
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            const failure = await deleteBoard();
            if (!failure) navigate("/", { replace: true });
            return failure;
          }}
        />
      )}
    </div>
  );
}
