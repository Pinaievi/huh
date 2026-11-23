import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Sprint, SprintInput } from "../api/sprints";
import { SPRINT_WEEKS, endForWeeks, fromDateInput, localToday, sprintWeeks, toDateInput, weeksLabel } from "../lib/sprints";

interface SprintDialogProps {
  sprint: Sprint | null;
  defaultName: string;
  onSave(input: SprintInput): Promise<string | null>;
  onDelete?(): Promise<string | null>;
  onClose(): void;
}

export function SprintDialog({ sprint, defaultName, onSave, onDelete, onClose }: SprintDialogProps) {
  const [name, setName] = useState(sprint?.name ?? defaultName);
  const [start, setStart] = useState(toDateInput(sprint?.startDate ?? null));
  const [end, setEnd] = useState(toDateInput(sprint?.endDate ?? null));
  // The preset length the dates follow, or `null` for dates picked by hand.
  const [weeks, setWeeks] = useState<number | null>(sprintWeeks(sprint?.startDate ?? null, sprint?.endDate ?? null));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const title = sprint ? "Edit sprint" : "New sprint";

  useEffect(() => {
    nameRef.current?.focus();
    nameRef.current?.select();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const pickWeeks = (value: number) => {
    const from = start || localToday();
    setStart(from);
    setEnd(endForWeeks(from, value));
    setWeeks(value);
  };

  const changeStart = (value: string) => {
    setStart(value);
    if (weeks !== null && value) setEnd(endForWeeks(value, weeks));
  };

  const changeEnd = (value: string) => {
    setEnd(value);
    setWeeks(sprintWeeks(fromDateInput(start), fromDateInput(value)));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Enter a sprint name.");
      return;
    }
    if (start && end && end < start) {
      setError("The end date cannot be before the start date.");
      return;
    }
    setBusy(true);
    setError(null);
    const startDate = fromDateInput(start);
    const endDate = fromDateInput(end);
    const input: SprintInput = sprint
      ? { name: trimmed, startDate, endDate }
      : {
          name: trimmed,
          ...(startDate ? { startDate } : {}),
          ...(endDate ? { endDate } : {}),
        };
    const failure = await onSave(input);
    if (failure) {
      setError(failure);
      setBusy(false);
    } else {
      onClose();
    }
  };

  const remove = async () => {
    if (!onDelete || !sprint) return;
    const label = sprint.name ?? `Sprint ${sprint.id}`;
    if (!window.confirm(`Delete ${label}? Its tasks stay on the board without a sprint.`)) return;
    setBusy(true);
    const failure = await onDelete();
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
        aria-label={title}
        onSubmit={submit}
        noValidate
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2>{title}</h2>

        <div className="field">
          <label htmlFor="sprint-name">Name</label>
          <input id="sprint-name" ref={nameRef} value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <div className="field">
          <span className="field-caption" id="sprint-length-label">
            Length
          </span>
          <div className="sprint-lengths" role="group" aria-labelledby="sprint-length-label">
            {SPRINT_WEEKS.map((value) => (
              <button
                key={value}
                className="length-chip"
                type="button"
                aria-pressed={weeks === value}
                onClick={() => pickWeeks(value)}
              >
                {weeksLabel(value)}
              </button>
            ))}
            <button className="length-chip" type="button" aria-pressed={weeks === null} onClick={() => setWeeks(null)}>
              Custom
            </button>
          </div>
        </div>

        <div className="sprint-dates">
          <div className="field">
            <label htmlFor="sprint-start">Start date</label>
            <input id="sprint-start" type="date" value={start} onChange={(e) => changeStart(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="sprint-end">End date</label>
            <input id="sprint-end" type="date" value={end} onChange={(e) => changeEnd(e.target.value)} />
          </div>
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <div className="dialog-actions sprint-dialog-actions">
          {onDelete && sprint && (
            <button className="button button-secondary button-danger" type="button" disabled={busy} onClick={() => void remove()}>
              Delete
            </button>
          )}
          <span className="header-spacer" />
          <button className="button button-secondary" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="button" type="submit" disabled={busy}>
            {sprint ? "Save" : "Create sprint"}
          </button>
        </div>
      </form>
    </div>
  );
}
