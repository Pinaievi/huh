import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

interface DeleteAccountDialogProps {
  email: string;
  onConfirm(): Promise<string | null>;
  onClose(): void;
}

export function DeleteAccountDialog({ email, onConfirm, onClose }: DeleteAccountDialogProps) {
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const matches = typed.trim().toLowerCase() === email.toLowerCase();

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
    if (!matches) return;
    setBusy(true);
    setError(null);
    const failure = await onConfirm();
    if (failure) {
      setError(failure);
      setBusy(false);
    }
  };

  return (
    <div className="overlay" onMouseDown={onClose}>
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Delete account"
        onSubmit={submit}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2>Delete your account?</h2>
        <p className="muted small">
          This cannot be undone. Boards where you are the only member are deleted with all their tasks. On boards with
          other people, ownership passes to another member and your tasks stay.
        </p>

        <div className="field">
          <label htmlFor="delete-confirm">
            Type <span className="mono">{email}</span> to confirm
          </label>
          <input
            id="delete-confirm"
            ref={inputRef}
            autoComplete="off"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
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
          <button className="button button-danger-solid" type="submit" disabled={busy || !matches}>
            {busy ? "Deleting…" : "Delete account"}
          </button>
        </div>
      </form>
    </div>
  );
}
