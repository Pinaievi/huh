import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { createBoard, listBoards } from "../api/boards";
import type { Board } from "../api/boards";
import { AppHeader } from "../components/AppHeader";
import { BoardStatsRow } from "../components/BoardStatsRow";
import { Icon } from "../components/Icon";
import { errorText } from "../hooks/useBoard";

export function BoardsPage() {
  const [boards, setBoards] = useState<Board[] | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      setBoards(await listBoards());
    } catch (e) {
      setError(errorText(e, "Could not load boards."));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    setError(null);
    try {
      await createBoard(name.trim());
      setName("");
      await load();
    } catch (e) {
      setError(errorText(e, "Could not create the board."));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="app">
      <AppHeader />
      <main className="board-main">
        <div className="board-title">
          <div>
            <h1>Your boards</h1>
          </div>
        </div>

        <form className="inline-form" onSubmit={submit}>
          <input
            aria-label="New board name"
            placeholder="New board name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button className="button" type="submit" disabled={creating || !name.trim()}>
            Create board
          </button>
        </form>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <section className="boards-panel" aria-label="Boards">
          {boards === null && !error && <p className="muted">Loading…</p>}
          {boards?.length === 0 && <p className="muted">No boards yet. Create your first one above.</p>}

          <ul className="board-list">
            {boards?.map((board) => (
              <li key={board.id}>
                <Link to={`/boards/${board.id}`}>
                  <span>{board.name ?? `Board ${board.id}`}</span>
                  <Icon name="arrow-right" />
                </Link>
                <BoardStatsRow boardId={board.id} name={board.name ?? `Board ${board.id}`} />
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
