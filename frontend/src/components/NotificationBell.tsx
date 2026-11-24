import { Link } from "react-router-dom";
import { useNotifications } from "../notifications/NotificationsContext";
import { Icon } from "./Icon";

export function NotificationBell() {
  const { unread } = useNotifications();
  const label = unread > 0 ? `Notifications, ${unread} unread` : "Notifications";

  return (
    <Link to="/notifications" className="icon-button bell-link" aria-label={label} title="Notifications">
      <Icon name="bell" size={18} />
      {unread > 0 && (
        <span className="bell-badge" aria-hidden="true">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}
