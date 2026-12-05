import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { createComment, deleteComment, listComments, updateComment } from "../api/comments";
import type { TaskComment } from "../api/comments";
import { useAuth } from "../auth/AuthContext";
import { errorText } from "../hooks/useBoard";
import {
  canDeleteComment,
  canEditComment,
  COMMENT_MAX,
  COMMENT_WARN,
  commentAuthor,
  commentProblem,
  wasEdited,
} from "../lib/comments";
import { formatWhen, timeAgo } from "../lib/git";
import { toneStyle, userTone } from "../lib/tone";
import { useNotifications } from "../notifications/NotificationsContext";

interface TaskCommentsProps {
  boardId: number;
  taskId: number;
  isOwner: boolean;
  /** Told the number of comments whenever it is known, so the task card can show it. */
  onCountChange?(count: number): void;
}

const isSendKey = (event: KeyboardEvent) => event.key === "Enter" && (event.ctrlKey || event.metaKey);

/** The newest "new comment" notification about this task, or 0. */
function latestCommentNotice(items: { id: number; type: string | null; payload: unknown }[], taskId: number): number {
  return items.reduce((latest, item) => {
    const about = (item.payload as { task_id?: unknown } | null)?.task_id;
    return item.type === "TASK_COMMENTED" && about === taskId ? Math.max(latest, item.id) : latest;
  }, 0);
}

function Counter({ text }: { text: string }) {
  const length = text.trim().length;
  if (length < COMMENT_WARN) return null;
  return (
    <span className="comment-counter mono" data-over={length > COMMENT_MAX || undefined}>
      {length} / {COMMENT_MAX}
    </span>
  );
}

export function TaskComments({ boardId, taskId, isOwner, onCountChange }: TaskCommentsProps) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { items } = useNotifications();
  const [comments, setComments] = useState<TaskComment[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [reload, setReload] = useState(0);
  const countChanged = useRef(onCountChange);
  countChanged.current = onCountChange;

  useEffect(() => {
    let cancelled = false;
    listComments(boardId, taskId)
      .then((data) => {
        if (cancelled) return;
        setComments(data);
        setLoadError(null);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setLoadError(errorText(e, "Could not load the comments."));
        setComments((current) => current ?? []);
      });
    return () => {
      cancelled = true;
    };
  }, [boardId, taskId, reload]);

  // Someone else commented while the task is open: their notification is the signal to read again.
  const latestNotice = latestCommentNotice(items, taskId);
  const seenNotice = useRef(latestNotice);
  useEffect(() => {
    if (latestNotice > seenNotice.current) {
      seenNotice.current = latestNotice;
      setReload((n) => n + 1);
    }
  }, [latestNotice]);

  useEffect(() => {
    if (comments && !loadError) countChanged.current?.(comments.length);
  }, [comments, loadError]);

  const send = async () => {
    const problem = commentProblem(draft);
    if (problem) {
      setError(problem);
      return;
    }
    setSending(true);
    setError(null);
    try {
      const created = await createComment(boardId, taskId, draft.trim());
      setComments((current) => [...(current ?? []), created]);
      setDraft("");
    } catch (e) {
      setError(errorText(e, "Could not post the comment."));
    } finally {
      setSending(false);
    }
  };

  const startEdit = (comment: TaskComment) => {
    setEditingId(comment.id);
    setEditText(comment.body);
    setError(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setError(null);
  };

  const saveEdit = async (comment: TaskComment) => {
    if (editText.trim() === comment.body) {
      cancelEdit();
      return;
    }
    const problem = commentProblem(editText);
    if (problem) {
      setError(problem);
      return;
    }
    setSavingEdit(true);
    setError(null);
    try {
      const saved = await updateComment(boardId, taskId, comment.id, editText.trim());
      setComments((current) => current?.map((item) => (item.id === saved.id ? saved : item)) ?? null);
      setEditingId(null);
    } catch (e) {
      setError(errorText(e, "Could not save the comment."));
    } finally {
      setSavingEdit(false);
    }
  };

  const remove = async (comment: TaskComment) => {
    if (!window.confirm("Delete this comment?")) return;
    setError(null);
    try {
      await deleteComment(boardId, taskId, comment.id);
      setComments((current) => current?.filter((item) => item.id !== comment.id) ?? null);
      if (editingId === comment.id) setEditingId(null);
    } catch (e) {
      setError(errorText(e, "Could not delete the comment."));
    }
  };

  const onDraftKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (isSendKey(event)) {
      event.preventDefault();
      void send();
    } else if (event.key === "Escape" && draft) {
      // The first Escape leaves the box and keeps the text; only the next one closes the task.
      event.stopPropagation();
      event.currentTarget.blur();
    }
  };

  const onEditKey = (event: KeyboardEvent<HTMLTextAreaElement>, comment: TaskComment) => {
    if (isSendKey(event)) {
      event.preventDefault();
      void saveEdit(comment);
    } else if (event.key === "Escape") {
      event.stopPropagation();
      cancelEdit();
    }
  };

  const count = comments?.length ?? 0;

  return (
    <section className="comments" aria-label="Comments">
      <div className="section-label">Comments{count > 0 && <span className="comment-count"> · {count}</span>}</div>

      {comments === null && <p className="muted small">Loading…</p>}
      {comments !== null && count === 0 && !loadError && <p className="muted small">No comments yet.</p>}
      {loadError && (
        <p className="field-error" role="alert">
          {loadError}
        </p>
      )}

      {count > 0 && (
        <ol className="comment-list">
          {comments?.map((comment) => {
            const name = commentAuthor(comment);
            const editing = editingId === comment.id;
            return (
              <li key={comment.id} className="comment" data-comment-id={comment.id}>
                <span
                  className="avatar"
                  style={comment.author ? toneStyle(userTone(comment.author.id)) : undefined}
                  aria-hidden="true"
                >
                  {comment.author ? name.charAt(0).toUpperCase() : "?"}
                </span>
                <div className="comment-main">
                  <div className="comment-head">
                    <span className="comment-author">{name}</span>
                    <time className="comment-time mono" dateTime={comment.createdAt} title={formatWhen(comment.createdAt)}>
                      {timeAgo(comment.createdAt)}
                    </time>
                    {wasEdited(comment) && (
                      <span className="comment-edited" title={`Edited ${formatWhen(comment.updatedAt)}`}>
                        edited
                      </span>
                    )}
                    {!editing && (
                      <span className="comment-actions">
                        {canEditComment(comment, userId) && (
                          <button className="link-button" type="button" onClick={() => startEdit(comment)}>
                            Edit
                          </button>
                        )}
                        {canDeleteComment(comment, userId, isOwner) && (
                          <button className="link-button" type="button" onClick={() => void remove(comment)}>
                            Delete
                          </button>
                        )}
                      </span>
                    )}
                  </div>
                  {editing ? (
                    <div className="comment-edit">
                      <textarea
                        aria-label="Edit comment"
                        rows={3}
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        onKeyDown={(e) => onEditKey(e, comment)}
                        autoFocus
                      />
                      <div className="comment-foot">
                        <Counter text={editText} />
                        <button
                          className="button button-secondary button-small"
                          type="button"
                          disabled={savingEdit}
                          onClick={cancelEdit}
                        >
                          Cancel
                        </button>
                        <button
                          className="button button-small"
                          type="button"
                          disabled={savingEdit || !editText.trim()}
                          onClick={() => void saveEdit(comment)}
                        >
                          {savingEdit ? "Saving…" : "Save"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="comment-body">{comment.body}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <div className="comment-compose">
        <textarea
          aria-label="Write a comment"
          placeholder="Write a comment…"
          rows={2}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onDraftKey}
        />
        <div className="comment-foot">
          <span className="muted small comment-hint">Ctrl+Enter to send</span>
          <Counter text={draft} />
          <button
            className="button button-small"
            type="button"
            disabled={sending || !draft.trim()}
            onClick={() => void send()}
          >
            {sending ? "Sending…" : "Comment"}
          </button>
        </div>
      </div>

      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
