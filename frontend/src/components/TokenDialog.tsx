import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

interface TokenDialogProps {
  repositoryName: string;
  onSave(accessToken: string): Promise<string | null>;
  onClose(): void;
}

export function TokenDialog({ repositoryName, onSave, onClose }: TokenDialogProps) {
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!token.trim()) return;
    setBusy(true);
    setError(null);
    const failure = await onSave(token.trim());
    if (failure) {
      setError(failure);
      setBusy(false);
    } else {
      onClose();
    }
  };

  return (
    <div className="overlay" onMouseDown={onClose}>
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Update access token"
        onSubmit={submit}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2>Update access token</h2>
        <p className="muted small">
          A new token for <span className="mono">{repositoryName}</span>. Syncing resumes right after it is accepted.
        </p>

        <div className="field">
          <label htmlFor="git-new-token">Access token</label>
          <input
            id="git-new-token"
            ref={inputRef}
            type="password"
            autoComplete="off"
            placeholder="ghp_…"
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <div className="dialog-actions">
          <button className="button button-secondary" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="button" type="submit" disabled={busy || !token.trim()}>
            {busy ? "Checking…" : "Save token"}
          </button>
        </div>
      </form>
    </div>
  );
}
