import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { createTransition, deleteTransition, listTransitions } from "../api/tasks";
import type { Column } from "../api/tasks";
import { errorText } from "../hooks/useBoard";
import {
  allMoves,
  canRemoveRule,
  findTransition,
  NODE_HEIGHT,
  NODE_WIDTH,
  neighbourMoves,
  planMoves,
  sortedRules,
  workflowLayout,
} from "../lib/transitions";
import type { ColumnTransition, Move } from "../lib/transitions";
import { columnTone, toneStyle } from "../lib/tone";
import { Icon } from "./Icon";

interface ColumnRulesDialogProps {
  boardId: number;
  columns: Column[];
  onClose(): void;
}

const columnName = (column: Column | undefined) => (column ? (column.name ?? `Column ${column.id}`) : "A removed column");
const shortName = (name: string) => (name.length > 16 ? `${name.slice(0, 15)}…` : name);
const LAST_RULE = "The last move cannot be removed. To lift every limit, turn the limit off.";

/** Lets the board owner draw which columns tasks may move between, as a workflow of arrows. */
export function ColumnRulesDialog({ boardId, columns, onClose }: ColumnRulesDialogProps) {
  const [rules, setRules] = useState<ColumnTransition[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The column clicked first: the next click picks where its tasks may go. */
  const [source, setSource] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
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
      if (event.key !== "Escape") return;
      // Escape first drops a half-made arrow or a selection, and only then closes the window.
      if (source !== null || selected !== null) {
        setSource(null);
        setSelected(null);
      } else {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, source, selected]);

  const columnIds = columns.map((column) => column.id);
  const byId = new Map(columns.map((column) => [column.id, column]));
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

  /** Makes the rules exactly the given moves, adding before removing so nothing is briefly unlimited. */
  const applyMoves = (wanted: Move[], failure: string) =>
    run(async () => {
      const current = rules ?? [];
      const { create, remove } = planMoves(current, wanted);
      let next = [...current];
      for (const [from, to] of create) next = [...next, await createTransition(boardId, from, to)];
      for (const rule of remove) {
        await deleteTransition(boardId, rule.id);
        next = next.filter((item) => item.id !== rule.id);
      }
      setRules(next);
      setSelected(null);
    }, failure);

  const setLimited = (on: boolean) => {
    setSource(null);
    setSelected(null);
    if (on) {
      // Turning limits on starts with every move allowed, so nothing is blocked until the owner removes it.
      void applyMoves(allMoves(columnIds), "Could not turn the limit on.");
      return;
    }
    if (!rules || !window.confirm("Remove every rule? Tasks will move between any columns again.")) return;
    void run(async () => {
      for (const rule of rules) await deleteTransition(boardId, rule.id);
      setRules([]);
    }, "Could not remove the rules.");
  };

  const add = (from: number, to: number) =>
    run(async () => {
      const created = await createTransition(boardId, from, to);
      setRules((current) => [...(current ?? []), created]);
      setSelected(created.id);
    }, "Could not add the move.");

  const remove = (rule: ColumnTransition) => {
    if (!rules || !canRemoveRule(rules)) return;
    void run(async () => {
      await deleteTransition(boardId, rule.id);
      setRules((current) => current?.filter((item) => item.id !== rule.id) ?? null);
      setSelected(null);
      setHovered(null);
    }, "Could not remove the move.");
  };

  const pickColumn = (id: number) => {
    if (!limited || busy) return;
    setSelected(null);
    if (source === null) {
      setSource(id);
      return;
    }
    setSource(null);
    if (source === id) return;
    const existing = findTransition(rules, source, id);
    if (existing) setSelected(existing.id);
    else void add(source, id);
  };

  const onNodeKey = (event: ReactKeyboardEvent, id: number) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      pickColumn(id);
    }
  };

  const layout = workflowLayout(columnIds, rules ?? []);
  const focus = hovered ?? selected;
  // The focused arrow is drawn last so it lies on top of the others.
  const arrows = [...layout.arrows].sort((a, b) => Number(a.rule.id === focus) - Number(b.rule.id === focus));
  const selectedRule = rules?.find((rule) => rule.id === selected);
  const stuck = limited ? columns.filter((from) => !rules.some((rule) => rule.fromColumnId === from.id)) : [];
  const unreachable = limited ? columns.filter((to) => !rules.some((rule) => rule.toColumnId === to.id)) : [];
  const ruleText = (rule: ColumnTransition) =>
    `${columnName(byId.get(rule.fromColumnId))} → ${columnName(byId.get(rule.toColumnId))}`;

  let hint = "Tasks can be moved from any column to any other. Turn the limit on to draw the allowed moves.";
  if (limited) {
    hint =
      source === null
        ? "Click a column, then the column its tasks may go to. Click an arrow to select it."
        : `Now click the column tasks in ${columnName(byId.get(source))} may go to. Esc cancels.`;
  }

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
            <div className="eyebrow">Board workflow</div>
            <h2>Column rules</h2>
          </div>
          <button ref={closeRef} className="icon-button" type="button" aria-label="Close column rules" onClick={onClose}>
            <Icon name="x" />
          </button>
        </div>

        {rules === null && !error && <p className="muted">Loading…</p>}

        {rules !== null && (
          <>
            <div className="rules-toolbar">
              <label className="setting">
                <input
                  type="checkbox"
                  checked={limited}
                  disabled={busy || columns.length < 2}
                  onChange={(event) => setLimited(event.target.checked)}
                />
                <span>Limit moves between columns</span>
              </label>
              {limited && (
                <div className="rules-presets">
                  <button
                    className="button button-secondary button-small"
                    type="button"
                    disabled={busy}
                    onClick={() => void applyMoves(allMoves(columnIds), "Could not change the moves.")}
                  >
                    Allow every move
                  </button>
                  <button
                    className="button button-secondary button-small"
                    type="button"
                    disabled={busy}
                    title="Tasks go only to the column right before or after"
                    onClick={() => void applyMoves(neighbourMoves(columnIds), "Could not change the moves.")}
                  >
                    Step by step
                  </button>
                </div>
              )}
            </div>

            <p className="muted small" role="status">
              {hint}
            </p>

            <div className="workflow-scroll">
              <svg
                className="workflow"
                width={layout.width}
                height={layout.height}
                viewBox={`0 0 ${layout.width} ${layout.height}`}
                data-limited={limited || undefined}
                data-focus={focus !== null || undefined}
                data-picking={source !== null || undefined}
                role="group"
                aria-label="Workflow: columns and the moves between them"
              >
                {arrows.map((arrow) => {
                  const from = byId.get(arrow.rule.fromColumnId);
                  return (
                    <g
                      key={arrow.rule.id}
                      className="wf-arrow"
                      style={from ? toneStyle(columnTone(from)) : undefined}
                      data-active={arrow.rule.id === focus || undefined}
                      onMouseEnter={() => setHovered(arrow.rule.id)}
                      onMouseLeave={() => setHovered(null)}
                      onClick={() => {
                        setSource(null);
                        setSelected(arrow.rule.id);
                      }}
                    >
                      <title>{ruleText(arrow.rule)}</title>
                      <path className="wf-line" d={arrow.path} />
                      <path className="wf-head" d={arrow.head} />
                      <path className="wf-hit" d={arrow.path} />
                    </g>
                  );
                })}
                {layout.nodes.map((node) => {
                  const column = byId.get(node.id)!;
                  const name = columnName(column);
                  return (
                    <g
                      key={node.id}
                      className="wf-node"
                      style={toneStyle(columnTone(column))}
                      transform={`translate(${node.x} ${node.y})`}
                      role={limited ? "button" : undefined}
                      tabIndex={limited ? 0 : undefined}
                      aria-label={limited ? (source === null ? `Start a move from ${name}` : `Allow a move to ${name}`) : name}
                      aria-pressed={limited ? source === node.id : undefined}
                      data-source={source === node.id || undefined}
                      onClick={() => pickColumn(node.id)}
                      onKeyDown={(event) => onNodeKey(event, node.id)}
                    >
                      <title>{name}</title>
                      <rect className="wf-box" width={NODE_WIDTH} height={NODE_HEIGHT} rx={10} />
                      <rect className="wf-bar" x={0} y={10} width={3} height={NODE_HEIGHT - 20} rx={1.5} />
                      <text x={NODE_WIDTH / 2} y={NODE_HEIGHT / 2} dominantBaseline="central" textAnchor="middle">
                        {shortName(name)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {limited && selectedRule && (
              <div className="rules-selected">
                <span>
                  Selected: <strong>{ruleText(selectedRule)}</strong>
                </span>
                <button
                  className="button button-secondary button-small"
                  type="button"
                  disabled={busy || !canRemoveRule(rules)}
                  title={canRemoveRule(rules) ? undefined : LAST_RULE}
                  onClick={() => remove(selectedRule)}
                >
                  Remove this move
                </button>
              </div>
            )}

            {limited && (stuck.length > 0 || unreachable.length > 0) && (
              <ul className="rules-warnings small">
                {stuck.length > 0 && <li>Tasks cannot be moved out of: {stuck.map(columnName).join(", ")}.</li>}
                {unreachable.length > 0 && <li>No task can be moved into: {unreachable.map(columnName).join(", ")}.</li>}
              </ul>
            )}

            {limited && (
              <div className="rules-table-wrap">
                <table className="task-table rules-table">
                  <thead>
                    <tr>
                      <th className="rules-from">From</th>
                      <th>To</th>
                      <th>
                        <span className="visually-hidden">Remove</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedRules(rules, columnIds).map((rule) => {
                      const from = byId.get(rule.fromColumnId);
                      const to = byId.get(rule.toColumnId);
                      return (
                        <tr
                          key={rule.id}
                          data-active={rule.id === focus || undefined}
                          onMouseEnter={() => setHovered(rule.id)}
                          onMouseLeave={() => setHovered(null)}
                          onClick={() => setSelected(rule.id)}
                        >
                          <td>
                            <span className="rules-column" style={from ? toneStyle(columnTone(from)) : undefined}>
                              <span className="column-dot" aria-hidden="true" />
                              {columnName(from)}
                            </span>
                          </td>
                          <td>
                            <span className="rules-arrow" aria-hidden="true">
                              <Icon name="arrow-right" size={14} />
                            </span>
                            <span className="rules-column" style={to ? toneStyle(columnTone(to)) : undefined}>
                              <span className="column-dot" aria-hidden="true" />
                              {columnName(to)}
                            </span>
                          </td>
                          <td className="rules-remove">
                            <button
                              className="delete-button"
                              type="button"
                              aria-label={`Remove the move ${ruleText(rule)}`}
                              title={canRemoveRule(rules) ? "Remove this move" : LAST_RULE}
                              disabled={busy || !canRemoveRule(rules)}
                              onClick={(event) => {
                                event.stopPropagation();
                                remove(rule);
                              }}
                            >
                              <Icon name="x" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {limited && (
              <p className="muted small">
                Only these moves are allowed, for every member and for you. New tasks can still be created in any
                column.
              </p>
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
