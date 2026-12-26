import { useState } from "react";
import type { FormEvent } from "react";
import { Icon } from "./Icon";

interface AddColumnProps {
  onAdd(name: string): Promise<boolean>;
}

export function AddColumn({ onAdd }: AddColumnProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  const close = () => {
    setOpen(false);
    setName("");
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    const added = await onAdd(name.trim());
    setSaving(false);
    if (added) close();
  };

  if (!open) {
    return (
      <button className="add-column" type="button" onClick={() => setOpen(true)}>
        <Icon name="plus" />
        Add column
      </button>
    );
  }

  return (
    <form className="add-column add-column-form" onSubmit={submit}>
      <input
        aria-label="New column name"
        placeholder="Column name"
        value={name}
        autoFocus
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") close();
        }}
      />
      <div className="add-column-actions">
        <button className="button button-small" type="submit" disabled={saving || !name.trim()}>
          Add
        </button>
        <button className="button button-secondary button-small" type="button" onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}
