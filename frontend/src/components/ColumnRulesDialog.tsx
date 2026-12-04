import { useCallback, useEffect, useRef, useState } from "react";
import { createTransition, deleteTransition, listTransitions } from "../api/tasks";
import type { Column } from "../api/tasks";
import { errorText } from "../hooks/useBoard";
import { allMoves, canRemoveRule, findTransition } from "../lib/transitions";
import type { ColumnTransition } from "../lib/transitions";
import { columnTone, toneStyle } from "../lib/tone";
import { Icon } from "./Icon";

interface ColumnRulesDialogProps {
  boardId: number;
  columns: Column[];
  onClose(): void;
}

const columnName = (column: Column) => column.name ?? `Column ${column.id}`;

/** Lets the board owner choose between which columns tasks may be moved. */
export function ColumnRulesDialog({ boardId, columns, onClose }: ColumnRulesDialogProps) {
  const [rules, setRules] = useState<ColumnTransition[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const load = useCallback(async () => {
    try {
      setRules(await listTransitions(boardId));
    } catch (e) {
      setError(errorText(e, "Could not load the column rules."));
    }
  }, [boardId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const limited = rules !== null && rules.length > 0;

  /** Runs one change, then shows what the server really has if anything went wrong. */
  const run = async (change: () => Promise<void>, failure: string) => {
    setBusy(true);
    setError(null);
    try {
      await change();
    } catch (e) {
      setError(errorText(e, failure));
      await load();
    } finally {
      setBusy(false);
    }
  };

  // Turning limits on starts with every move allowed, so nothing is blocked until the owner unticks it.
  const limitMoves = () =>
    run(async () => {
      const created: ColumnTransition[] = [];
      for (const [from, to] of allMoves(columns.map((column) => column.id))) {
        created.push(await createTransition(boardId, from, to));
      }
      setRules(created);
    }, "Could not turn the rules on.");

  const freeMoves = () => {
    if (!rules) return;
    if (!window.confirm("Remove every rule? Tasks will move between any columns again.")) return;
    void run(async () => {
      for (const rule of rules) await deleteTransition(boardId, rule.id);
      setRules([]);
    }, "Could not remove the rules.");
  };

  const toggle = (from: number, to: number) => {
    if (!rules) return;
    const rule = findTransition(rules, from, to);
    void run(async () => {
      if (rule) {
        await deleteTransition(boardId, rule.id);
        setRules((current) => current?.filter((item) => item.id !== rule.id) ?? null);
      } else {
        const created = await createTransition(boardId, from, to);
        setRules((current) => [...(current ?? []), created]);
      }
    }, "Could not save the rule.");
  };

  return (
    <div className="overlay" onMouseDown={onClose}>
      <div
        className="dialog rules-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Column rules"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="report-head">
          <div>
            <div className="eyebrow">Board settings</div>
            <h2>Column rules</h2>
          </div>
          <button ref={closeRef} className="icon-button" type="button" aria-label="Close column rules" onClick={onClose}>
            <Icon name="x" />
          </button>
        </div>

        {rules === null && !error && <p className="muted">Loading…</p>}

        {rules !== null && (
          <>
            <label className="setting">
              <input
                type="checkbox"
                checked={limited}
                disabled={busy || columns.length < 2}
                onChange={() => (limited ? freeMoves() : void limitMoves())}
              />
              <span>Limit moves between columns</span>
            </label>

            {!limited ? (
              <p className="muted small">
                Tasks can be moved from any column to any other. Turn the limit on to choose which moves are allowed:
                at first every move stays allowed, then untick the ones you want to block.
              </p>
            ) : (
              <>
                <p className="muted small">
                  Only the ticked moves are allowed, for every member and for you. Any other move is refused. New
                  tasks can still be created in any column.
                </p>
                <div className="rules-list">
                  {columns.map((from) => {
                    const targets = columns.filter((to) => to.id !== from.id);
                    const open = targets.some((to) => findTransition(rules, from.id, to.id));
                    return (
                      <fieldset key={from.id} className="rules-row" style={toneStyle(columnTone(from))}>
                        <legend>
                          <span className="column-dot" aria-hidden="true" />
                          From {columnName(from)} to
                        </legend>
                        <div className="rules-targets">
                          {targets.map((to) => {
                            const rule = findTransition(rules, from.id, to.id);
                            const locked = rule !== undefined && !canRemoveRule(rules);
                            return (
                              <label
                                key={to.id}
                                className="rules-target"
                                data-checked={rule !== undefined || undefined}
                                title={
                                  locked
                                    ? "The last allowed move cannot be removed. To lift every limit, turn the limit off."
                                    : undefined
                                }
                              >
                                <input
                                  type="checkbox"
                                  checked={rule !== undefined}
                                  disabled={busy || locked}
                                  onChange={() => toggle(from.id, to.id)}
                                />
                                {columnName(to)}
                              </label>
                            );
                          })}
                        </div>
                        {!open && <p className="muted small">Tasks in {columnName(from)} cannot be moved out of it.</p>}
                      </fieldset>
                    );
                  })}
                </div>
              </>
            )}
          </>
        )}

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <div className="dialog-actions">
          {busy && (
            <span className="muted small rules-saving" role="status">
              Saving…
            </span>
          )}
          <button className="button button-secondary" type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
