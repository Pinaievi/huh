import { Icon } from "../../components/Icon";
import { useBoardContext } from "../../hooks/useBoard";
import { columnTone, toneStyle } from "../../lib/tone";

export function ListView() {
  const { board, columns, tasks, isOwner, remove, openTask } = useBoardContext();
  const columnName = new Map(columns.map((column) => [column.id, column.name ?? `Column ${column.id}`]));
  const columnById = new Map(columns.map((column) => [column.id, column]));
  const ordered = [...tasks].sort(
    (a, b) =>
      columns.findIndex((c) => c.id === a.columnId) - columns.findIndex((c) => c.id === b.columnId) ||
      a.position - b.position,
  );

  return (
    <>
      <div className="board-title">
        <div>
          <h1>{board.name ?? `Board ${board.id}`}</h1>
        </div>
        <span className="mono">{tasks.length} tasks</span>
      </div>

      {ordered.length === 0 ? (
        <p className="muted">No tasks yet. Use New task to add one.</p>
      ) : (
        <table className="task-table">
          <thead>
            <tr>
              <th>Task</th>
              <th>Status</th>
              <th>Assignee</th>
              {isOwner && <th aria-label="Actions" />}
            </tr>
          </thead>
          <tbody>
            {ordered.map((task) => {
              const assignee = task.assignees[0]?.user;
              return (
                <tr key={task.id}>
                  <td>
                    <button className="row-title" type="button" onClick={() => openTask(task.id)}>
                      {task.title ?? `Task ${task.id}`}
                    </button>
                  </td>
                  <td>
                    <span className="status" style={toneStyle(columnTone(columnById.get(task.columnId) ?? { id: 0, kind: "CUSTOM" }))}>
                      {columnName.get(task.columnId)}
                    </span>
                  </td>
                  <td className="muted">{assignee ? (assignee.username ?? assignee.email) : "—"}</td>
                  {isOwner && (
                    <td className="actions">
                      <button
                        className="delete-button"
                        type="button"
                        aria-label={`Delete task ${task.title ?? task.id}`}
                        onClick={() => void remove(task)}
                      >
                        <Icon name="x" />
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {!isOwner && <p className="muted small">Only the board owner can delete tasks.</p>}
    </>
  );
}
