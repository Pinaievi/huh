import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { DraggableAttributes, DraggableSyntheticListeners } from "@dnd-kit/core";
import type { Column } from "../api/tasks";
import { Icon } from "./Icon";

interface ColumnHeaderProps {
  column: Column;
  count: number;
  index: number;
  total: number;
  canManage: boolean;
  onRename(name: string): Promise<boolean>;
  onDelete(): void;
  onMove(delta: -1 | 1): void;
  handle?: {
    ref: (element: HTMLElement | null) => void;
    listeners?: DraggableSyntheticListeners;
    attributes?: DraggableAttributes;
  };
}

export function ColumnHeader({
  column,
  count,
  index,
  total,
  canManage,
  onRename,
  onDelete,
  onMove,
  handle,
}: ColumnHeaderProps) {
  const label = column.name ?? `Column ${column.id}`;
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const startRename = () => {
    setMenuOpen(false);
    setDraft(column.name ?? "");
    setRenaming(true);
  };

  const submitRename = async (event: FormEvent) => {
    event.preventDefault();
    const name = draft.trim();
    if (!name || name === column.name) {
      setRenaming(false);
      return;
    }
    if (await onRename(name)) setRenaming(false);
  };

  const choose = (action: () => void) => {
    setMenuOpen(false);
    action();
  };

  return (
    <div className="column-head">
      {canManage && handle && !renaming && (
        <button
          className="drag-handle"
          type="button"
          ref={handle.ref}
          aria-label={`Drag column ${label}`}
          {...handle.listeners}
          {...handle.attributes}
        >
          <Icon name="grip" />
        </button>
      )}
      <span className="column-dot" aria-hidden="true" />
      {renaming ? (
        <form className="column-rename" onSubmit={submitRename}>
          <input
            aria-label="Column name"
            value={draft}
            autoFocus
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setRenaming(false);
            }}
          />
        </form>
      ) : (
        <h2>{label}</h2>
      )}

      <div className="column-head-side">
        <span className="mono">{count}</span>
        {canManage && !renaming && (
          <div className="menu-wrap" ref={menuRef}>
            <button
              className="delete-button"
              type="button"
              aria-label={`Options for column ${label}`}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <Icon name="more" />
            </button>
            {menuOpen && (
              <div className="menu" role="menu">
                <button role="menuitem" type="button" onClick={startRename}>
                  Rename
                </button>
                <button role="menuitem" type="button" disabled={index === 0} onClick={() => choose(() => onMove(-1))}>
                  Move left
                </button>
                <button
                  role="menuitem"
                  type="button"
                  disabled={index === total - 1}
                  onClick={() => choose(() => onMove(1))}
                >
                  Move right
                </button>
                <button
                  role="menuitem"
                  type="button"
                  className="menu-danger"
                  disabled={column.kind !== "CUSTOM"}
                  title={column.kind !== "CUSTOM" ? "Default columns can't be deleted" : undefined}
                  onClick={() => choose(onDelete)}
                >
                  Delete
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
