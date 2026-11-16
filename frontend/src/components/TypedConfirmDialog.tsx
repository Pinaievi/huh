import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";

interface TypedConfirmDialogProps {
  title: string;
  description: ReactNode;
  /** The exact text the user has to type (compared without case or surrounding spaces). */
  expected: string;
  confirmLabel: string;
  busyLabel: string;
  onConfirm(): Promise<string | null>;
  onClose(): void;
}

/** A destructive confirmation: the button stays disabled until the user types `expected`. */
export function TypedConfirmDialog({
  title,
  description,
  expected,
  confirmLabel,
  busyLabel,
  onConfirm,
  onClose,
}: TypedConfirmDialogProps) {
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const matches = typed.trim().toLowerCase() === expected.trim().toLowerCase();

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
        aria-label={title}
        onSubmit={submit}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2>{title}</h2>
        <div className="muted small">{description}</div>

        <div className="field">
          <label htmlFor="typed-confirm">
            Type <span className="mono">{expected}</span> to confirm
          </label>
          <input
            id="typed-confirm"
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
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
