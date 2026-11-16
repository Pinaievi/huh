import { Icon } from "../../components/Icon";
import { useBoardContext } from "../../hooks/useBoard";
import { pickerOrder, sprintName, sprintOptionLabel } from "../../lib/sprints";
import { columnTone, toneStyle } from "../../lib/tone";

export function ListView() {
  const { board, columns, tasks, sprints, isOwner, canManageTask, assignSprint, remove, openTask } =
    useBoardContext();
  const columnName = new Map(columns.map((column) => [column.id, column.name ?? `Column ${column.id}`]));
  const columnById = new Map(columns.map((column) => [column.id, column]));
  const sprintById = new Map(sprints.map((sprint) => [sprint.id, sprint]));
  const pickable = pickerOrder(sprints);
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
              <th>Sprint</th>
              <th>Status</th>
              <th>Assignee</th>
              {isOwner && <th aria-label="Actions" />}
            </tr>
          </thead>
          <tbody>
            {ordered.map((task) => {
              const assignee = task.assignees[0]?.user;
              const sprint = task.sprintId === null ? undefined : sprintById.get(task.sprintId);
              const title = task.title ?? `Task ${task.id}`;
              return (
                <tr key={task.id}>
                  <td>
                    <button className="row-title" type="button" onClick={() => openTask(task.id)}>
                      {title}
                    </button>
                  </td>
                  <td>
                    {canManageTask(task) ? (
                      <select
                        className="task-sprint"
                        aria-label={`Sprint of ${title}`}
                        value={task.sprintId ?? ""}
                        onChange={(e) => void assignSprint(task, e.target.value === "" ? null : Number(e.target.value))}
                      >
                        <option value="">No sprint</option>
                        {pickable.map((item) => (
                          <option key={item.id} value={item.id}>
                            {sprintOptionLabel(item)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className={sprint ? "task-sprint-text" : "task-sprint-text muted"}>
                        {sprint ? sprintName(sprint) : "—"}
                      </span>
                    )}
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
                        aria-label={`Delete task ${title}`}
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
