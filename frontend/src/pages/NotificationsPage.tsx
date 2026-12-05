import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { AppNotification } from "../api/notifications";
import { AppHeader } from "../components/AppHeader";
import { Icon } from "../components/Icon";
import type { IconName } from "../components/Icon";
import { useAuth } from "../auth/AuthContext";
import { timeAgo } from "../lib/git";
import { describeNotification, notificationTarget, resolveBoardId, targetPath } from "../lib/notifications";
import type { BoardIndex, NotificationKind } from "../lib/notifications";
import { loadBoardIndex } from "../notifications/boardIndex";
import { useNotifications } from "../notifications/NotificationsContext";

const ICONS: Record<NotificationKind, IconName> = {
  assigned: "user",
  task: "pencil",
  comment: "message",
  deadline: "clock",
  overdue: "clock",
  sprint: "flag",
  other: "bell",
};

export function NotificationsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { items, unread, loading, error, markRead, markAllRead } = useNotifications();
  const [openError, setOpenError] = useState<string | null>(null);
  const index = useRef<BoardIndex | null>(null);
  const telegramLinked = Boolean(user?.telegramChatId);
  const viaTelegram = telegramLinked && user?.notificationChannel === "TELEGRAM";

  // The backend does not say which board a notification belongs to yet (it only sends the task or
  // sprint id), so the board is looked up once and remembered. When `board_id` arrives it is used as is.
  const open = async (item: AppNotification) => {
    setOpenError(null);
    if (item.readAt === null) void markRead(item.id);
    const target = notificationTarget(item);
    if (!target) return;
    try {
      let boardId = index.current ? resolveBoardId(target, index.current) : target.boardId;
      if (boardId === null) {
        index.current = await loadBoardIndex();
        boardId = resolveBoardId(target, index.current);
      }
      if (boardId === null) {
        setOpenError("Could not find it. The task or sprint may have been deleted.");
        return;
      }
      navigate(targetPath(target, boardId));
    } catch {
      setOpenError("Could not open it. Try again in a moment.");
    }
  };

  return (
    <div className="app">
      <AppHeader />
      <main className="board-main notifications-page">
        <Link to="/" className="back-link">
          <Icon name="arrow-left" />
          All boards
        </Link>

        <div className="board-title">
          <div>
            <div className="eyebrow">Account</div>
            <h1 className="page-title">Notifications</h1>
          </div>
          <div className="board-title-side">
            <span className="mono">{unread > 0 ? `${unread} unread` : "All read"}</span>
            <button className="button button-secondary button-small" type="button" disabled={unread === 0} onClick={() => void markAllRead()}>
              Mark all as read
            </button>
          </div>
        </div>

        {viaTelegram ? (
          <p className="notification-hint muted small">
            Reminders are sent to your Telegram. Only the ones that could not be delivered there appear on this page.
          </p>
        ) : (
          !telegramLinked && (
            <p className="notification-hint muted small">
              Want these in Telegram too? <Link to="/profile">Connect Telegram in your profile</Link>.
            </p>
          )
        )}

        {(error || openError) && (
          <p className="form-error" role="alert">
            {openError ?? error}
          </p>
        )}

        {loading ? (
          <p className="muted">Loading…</p>
        ) : items.length === 0 ? (
          <div className="notification-empty">
            <Icon name="bell" size={24} />
            <p>No notifications yet.</p>
            <p className="muted small">
              You will see it here when tasks on your boards change, a deadline gets close, or a sprint is ending.
            </p>
          </div>
        ) : (
          <ul className="notification-list" aria-label="Notifications">
            {items.map((item) => {
              const { title, text, kind } = describeNotification(item, user?.id ?? null);
              const isUnread = item.readAt === null;
              const canOpen = notificationTarget(item) !== null;
              const body = (
                <>
                  <span className="notification-title">
                    {title}
                    {isUnread && <span className="visually-hidden"> (unread)</span>}
                  </span>
                  {text && <span className="notification-text muted">{text}</span>}
                </>
              );
              return (
                <li key={item.id} className="notification-item" data-unread={isUnread || undefined}>
                  <span className="notification-dot" aria-hidden="true" />
                  <span className="notification-icon" data-kind={kind} aria-hidden="true">
                    <Icon name={ICONS[kind]} size={16} />
                  </span>
                  {canOpen ? (
                    <button className="notification-body notification-open" type="button" onClick={() => void open(item)}>
                      {body}
                    </button>
                  ) : (
                    <div className="notification-body">{body}</div>
                  )}
                  <span className="notification-time mono">{timeAgo(item.createdAt)}</span>
                  {isUnread ? (
                    <button
                      className="button button-secondary button-small"
                      type="button"
                      aria-label={`Mark as read: ${title}`}
                      onClick={() => void markRead(item.id)}
                    >
                      Mark as read
                    </button>
                  ) : (
                    <span className="notification-spacer" aria-hidden="true" />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
