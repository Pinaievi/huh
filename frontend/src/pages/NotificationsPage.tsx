import { Link } from "react-router-dom";
import { AppHeader } from "../components/AppHeader";
import { Icon } from "../components/Icon";
import { useAuth } from "../auth/AuthContext";
import { timeAgo } from "../lib/git";
import { describeNotification } from "../lib/notifications";
import { useNotifications } from "../notifications/NotificationsContext";

export function NotificationsPage() {
  const { user } = useAuth();
  const { items, unread, loading, error, markRead, markAllRead } = useNotifications();
  const telegramLinked = Boolean(user?.telegramChatId);
  const viaTelegram = telegramLinked && user?.notificationChannel === "TELEGRAM";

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

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        {loading ? (
          <p className="muted">Loading…</p>
        ) : items.length === 0 ? (
          <div className="notification-empty">
            <Icon name="bell" size={24} />
            <p>No notifications yet.</p>
            <p className="muted small">You will see it here when a task is assigned to you or a sprint of your board finishes.</p>
          </div>
        ) : (
          <ul className="notification-list" aria-label="Notifications">
            {items.map((item) => {
              const { title, text } = describeNotification(item, user?.id ?? null);
              const isUnread = item.readAt === null;
              return (
                <li key={item.id} className="notification-item" data-unread={isUnread || undefined}>
                  <span className="notification-dot" aria-hidden="true" />
                  <div className="notification-body">
                    <div className="notification-title">
                      {title}
                      {isUnread && <span className="visually-hidden"> (unread)</span>}
                    </div>
                    {text && <div className="notification-text muted">{text}</div>}
                  </div>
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
