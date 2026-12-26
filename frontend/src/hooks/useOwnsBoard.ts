import { useEffect, useState } from "react";
import { listBoards, listMembers } from "../api/boards";

/**
 * Whether the user is an owner of at least one board.
 * `null` while that is being found out, and also if it could not be found out.
 */
export function useOwnsBoard(userId: number | undefined): boolean | null {
  const [owns, setOwns] = useState<boolean | null>(null);

  useEffect(() => {
    if (userId === undefined) return;
    let cancelled = false;
    void (async () => {
      try {
        const boards = await listBoards();
        const lists = await Promise.all(boards.map((board) => listMembers(board.id)));
        const result = lists.some((members) => members.some((m) => m.userId === userId && m.role === "OWNER"));
        if (!cancelled) setOwns(result);
      } catch {
        if (!cancelled) setOwns(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  return owns;
}
