import { useEffect, useRef, useState } from "react";
import { createTelegramLink, getTelegramStatus, unlinkTelegram } from "../api/notifications";
import type { TelegramLink } from "../api/notifications";
import { useAuth } from "../auth/AuthContext";
import { errorText } from "../hooks/useBoard";
import { botLink, minutesLeft, startCommand } from "../lib/notifications";

const POLL_MS = 3_000;
const BOT_USERNAME = import.meta.env.VITE_TELEGRAM_BOT_USERNAME as string | undefined;

/** Links the account to the Synchro Telegram bot: get a code, send it to the bot, wait for the answer. */
interface TelegramConnectProps {
  /** Called after Telegram was disconnected and reminders went back to the site. */
  onDisconnected?(): void;
}

export function TelegramConnect({ onDisconnected }: TelegramConnectProps = {}) {
  const { user, refreshUser, updateProfile } = useAuth();
  const connected = Boolean(user?.telegramChatId);
  const [link, setLink] = useState<TelegramLink | null>(null);
  const [expired, setExpired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const refresh = useRef(refreshUser);
  refresh.current = refreshUser;

  // While a code is waiting, ask the server every few seconds whether the bot has seen it.
  useEffect(() => {
    if (!link || connected) return;
    let stopped = false;
    const expiry = Date.parse(link.expiresAt);

    const tick = async () => {
      setNow(Date.now());
      if (Date.now() >= expiry) {
        setExpired(true);
        setLink(null);
        return;
      }
      try {
        const status = await getTelegramStatus();
        if (!stopped && status.connected) {
          await refresh.current();
          if (!stopped) setLink(null);
        }
      } catch {
        // A failed check is not fatal: the next one runs in a few seconds.
      }
    };

    const timer = window.setInterval(() => void tick(), POLL_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [link, connected]);

  const start = async () => {
    setBusy(true);
    setError(null);
    setExpired(false);
    setCopied(false);
    try {
      setLink(await createTelegramLink());
      setNow(Date.now());
    } catch (e) {
      setError(errorText(e, "Could not get a connection code."));
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async () => {
    if (!window.confirm("Disconnect Telegram? Reminders will be shown on the site instead.")) return;
    setBusy(true);
    setError(null);
    try {
      await unlinkTelegram();
      // Without a chat the server already sends everything to the site; the setting should say so too.
      if (user?.notificationChannel === "TELEGRAM") await updateProfile({ notificationChannel: "WEB" });
      else await refreshUser();
      onDisconnected?.();
    } catch (e) {
      setError(errorText(e, "Could not disconnect Telegram."));
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  if (connected && !link) {
    return (
      <div className="telegram-box" data-state="connected">
        <p className="muted small">
          Telegram is connected <span className="mono">· chat {user?.telegramChatId}</span>
        </p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="profile-actions">
          <button className="button button-secondary button-small" type="button" disabled={busy} onClick={() => void disconnect()}>
            {busy ? "Disconnecting…" : "Disconnect Telegram"}
          </button>
        </div>
      </div>
    );
  }

  if (link) {
    const command = startCommand(link.code);
    const url = botLink(BOT_USERNAME, link.code);
    const minutes = minutesLeft(link.expiresAt, now);
    return (
      <div className="telegram-box" data-state="waiting">
        <ol className="telegram-steps">
          <li>
            {url ? (
              <>
                Open the Synchro bot in Telegram:{" "}
                <a href={url} target="_blank" rel="noreferrer">
                  open the bot
                </a>
                , then press Start.
              </>
            ) : (
              "Open the Synchro bot in Telegram."
            )}
          </li>
          <li>
            {url ? "If Start did nothing, send the bot this message:" : "Send the bot this message:"}
            <span className="telegram-code">
              <code className="mono">{command}</code>
              <button className="button button-secondary button-small" type="button" onClick={() => void copy(command)}>
                {copied ? "Copied" : "Copy"}
              </button>
            </span>
          </li>
        </ol>
        <p className="muted small" role="status">
          Waiting for Telegram… The code works for {minutes} more {minutes === 1 ? "minute" : "minutes"}.
        </p>
        <div className="profile-actions">
          <button className="button button-secondary button-small" type="button" onClick={() => setLink(null)}>
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="telegram-box" data-state="idle">
      <p className="muted small profile-telegram">
        {expired
          ? "The code expired. Get a new one to connect Telegram."
          : "Telegram is not connected to this account yet. Until it is, reminders are shown on the site."}
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="profile-actions">
        <button className="button button-secondary button-small" type="button" disabled={busy} onClick={() => void start()}>
          {busy ? "Getting a code…" : expired ? "Get a new code" : "Connect Telegram"}
        </button>
      </div>
    </div>
  );
}
