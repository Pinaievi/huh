import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import type { NotificationChannel } from "../api/auth";
import { useAuth } from "../auth/AuthContext";
import { AppHeader } from "../components/AppHeader";
import { DeleteAccountDialog } from "../components/DeleteAccountDialog";
import { Icon } from "../components/Icon";
import { TextField } from "../components/TextField";
import { errorText } from "../hooks/useBoard";
import { useOwnsBoard } from "../hooks/useOwnsBoard";
import {
  CHANNELS,
  detailsChanges,
  displayName,
  initial,
  memberSince,
  validateDetails,
  validatePassword,
} from "../lib/profile";
import type { DetailsErrors, PasswordErrors } from "../lib/profile";
import { toneStyle, userTone } from "../lib/tone";

function DetailsCard() {
  const { user, updateProfile } = useAuth();
  const [username, setUsername] = useState(user?.username ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [errors, setErrors] = useState<DetailsErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!user) return null;
  const changes = detailsChanges(user, { username, email });
  const dirty = Object.keys(changes).length > 0;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found = validateDetails({ username, email });
    setErrors(found);
    if (Object.keys(found).length > 0 || !dirty) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await updateProfile(changes);
      setSaved(true);
    } catch (e) {
      setError(errorText(e, "Could not save your profile."));
    } finally {
      setBusy(false);
    }
  };

  const edit = (apply: () => void) => {
    apply();
    setSaved(false);
  };

  return (
    <section className="profile-card" aria-label="Details">
      <div>
        <h2>Details</h2>
        <p className="muted small">Your name is shown to the rest of the team. You sign in with your email.</p>
      </div>
      <form className="profile-form" onSubmit={submit} noValidate>
        <div className="profile-fields">
          <TextField
            label="Name"
            autoComplete="name"
            value={username}
            error={errors.username}
            onChange={(e) => edit(() => setUsername(e.target.value))}
          />
          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            error={errors.email}
            onChange={(e) => edit(() => setEmail(e.target.value))}
          />
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="profile-actions">
          <button className="button" type="submit" disabled={busy || !dirty}>
            {busy ? "Saving…" : "Save changes"}
          </button>
          {saved && !dirty && (
            <span className="profile-saved" role="status">
              Saved
            </span>
          )}
        </div>
      </form>
    </section>
  );
}

function NotificationsCard() {
  const { user, updateProfile } = useAuth();
  const [channel, setChannel] = useState<NotificationChannel>(user?.notificationChannel ?? "WEB");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!user) return null;
  const dirty = channel !== user.notificationChannel;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!dirty) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await updateProfile({ notificationChannel: channel });
      setSaved(true);
    } catch (e) {
      setError(errorText(e, "Could not save the setting."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="profile-card" aria-label="Notifications">
      <div>
        <h2>Notifications</h2>
        <p className="muted small">Where Synchro should remind you about tasks and finished sprints.</p>
      </div>
      <form className="profile-form" onSubmit={submit}>
        <fieldset className="channel-list">
          <legend className="visually-hidden">Notification channel</legend>
          {CHANNELS.map((option) => (
            <label key={option.value} className="channel-option" data-selected={channel === option.value || undefined}>
              <input
                type="radio"
                name="channel"
                value={option.value}
                checked={channel === option.value}
                onChange={() => {
                  setChannel(option.value);
                  setSaved(false);
                }}
              />
              <span>
                <span className="channel-title">{option.title}</span>
                <span className="channel-text">{option.text}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <p className="muted small profile-telegram">
          {user.telegramChatId ? (
            <>
              Telegram is connected <span className="mono">· chat {user.telegramChatId}</span>
            </>
          ) : (
            "Telegram is not connected to this account yet. Until it is, reminders are shown on the site."
          )}
        </p>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="profile-actions">
          <button className="button" type="submit" disabled={busy || !dirty}>
            {busy ? "Saving…" : "Save"}
          </button>
          {saved && !dirty && (
            <span className="profile-saved" role="status">
              Saved
            </span>
          )}
        </div>
      </form>
    </section>
  );
}

function PasswordCard() {
  const { changePassword } = useAuth();
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<PasswordErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found = validatePassword({ oldPassword, newPassword, confirm });
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    setError(null);
    try {
      await changePassword(oldPassword, newPassword);
    } catch (e) {
      setError(errorText(e, "Could not change the password."));
      setBusy(false);
    }
  };

  return (
    <section className="profile-card" aria-label="Password">
      <div>
        <h2>Password</h2>
        <p className="muted small">After a change you are signed out on every device and sign in again.</p>
      </div>
      <form className="profile-form" onSubmit={submit} noValidate>
        <TextField
          label="Current password"
          type="password"
          autoComplete="current-password"
          value={oldPassword}
          error={errors.oldPassword}
          onChange={(e) => setOldPassword(e.target.value)}
        />
        <div className="profile-fields">
          <TextField
            label="New password"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            error={errors.newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <TextField
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            value={confirm}
            error={errors.confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="profile-actions">
          <button className="button" type="submit" disabled={busy || !oldPassword || !newPassword}>
            {busy ? "Changing…" : "Change password"}
          </button>
        </div>
      </form>
    </section>
  );
}

export function ProfilePage() {
  const { user, deleteAccount } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const ownsBoard = useOwnsBoard(user?.id);

  if (!user) return null;

  return (
    <div className="app">
      <AppHeader />
      <main className="board-main profile-page">
        <Link to="/" className="back-link">
          <Icon name="arrow-left" />
          All boards
        </Link>

        <div className="profile-layout">
          <div className="profile-main">
            <div>
              <div className="eyebrow">Account</div>
              <h1 className="page-title">Profile</h1>
            </div>

            <DetailsCard />
            <NotificationsCard />
            <PasswordCard />

            {ownsBoard === true && (
              <section className="profile-card profile-danger" aria-label="Delete account">
                <div>
                  <h2>Delete account</h2>
                  <p className="muted small">
                    Removes your account for good. Boards you share with others stay with them.
                  </p>
                </div>
                <div className="profile-actions">
                  <button className="button button-secondary button-danger" type="button" onClick={() => setDeleting(true)}>
                    Delete account…
                  </button>
                </div>
              </section>
            )}
          </div>

          <div className="side-column">
            <aside className="roles-panel profile-summary" aria-label="Account summary">
              <span className="profile-avatar" aria-hidden="true" style={toneStyle(userTone(user.id))}>
                {initial(user)}
              </span>
              <div className="profile-summary-name">{displayName(user)}</div>
              <div className="member-email">{user.email}</div>
              <div className="role-item profile-summary-row">
                <span className="side-label">Member since</span>
                <span className="mono">{memberSince(user.createdAt)}</span>
              </div>
              <div className="role-item profile-summary-row">
                <span className="side-label">Notifications</span>
                <span className="mono">{user.notificationChannel === "TELEGRAM" ? "Telegram" : "On the site"}</span>
              </div>
            </aside>
          </div>
        </div>
      </main>

      {deleting && (
        <DeleteAccountDialog
          email={user.email}
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            try {
              await deleteAccount();
              return null;
            } catch (e) {
              return errorText(e, "Could not delete the account.");
            }
          }}
        />
      )}
    </div>
  );
}
