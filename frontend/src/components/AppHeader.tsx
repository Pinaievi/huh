import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { toneStyle, userTone } from "../lib/tone";
import { NotificationBell } from "./NotificationBell";

interface AppHeaderProps {
  children?: ReactNode;
}

export function AppHeader({ children }: AppHeaderProps) {
  const { user, logout } = useAuth();

  return (
    <header className="app-header">
      <Link to="/" className="brand">
        <span className="brand-mark">S</span>
        <span className="brand-name">Synchro</span>
      </Link>
      {children}
      <div className="header-spacer" />
      <NotificationBell />
      <div className="header-user">
        <Link to="/profile" className="header-user-link" title="Your profile">
          <span className="avatar" aria-hidden="true" style={toneStyle(userTone(user?.id ?? 0))}>
            {(user?.username ?? user?.email ?? "?").charAt(0).toUpperCase()}
          </span>
          <span className="header-user-name">{user?.username ?? user?.email}</span>
        </Link>
        <button className="link-button" type="button" onClick={() => void logout()}>
          Sign out
        </button>
      </div>
    </header>
  );
}
