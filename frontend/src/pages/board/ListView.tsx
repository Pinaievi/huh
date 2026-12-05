import { useState } from "react";
import type { Sprint } from "../../api/sprints";
import { Icon } from "../../components/Icon";
import { SprintDialog } from "../../components/SprintDialog";
import { useBoardContext } from "../../hooks/useBoard";
import type { SprintFolder } from "../../lib/sprints";
import { formatDateRange, pickerOrder, sprintFolders, sprintName, sprintOptionLabel } from "../../lib/sprints";
import { taskRef } from "../../lib/taskRef";
import { columnTone, toneStyle } from "../../lib/tone";

const STATUS_WORD: Record<Sprint["status"], string> = {
  ACTIVE: "Active",
  PLANNED: "Planned",
  COMPLETED: "Completed",
};

export function ListView() {
  const { board, columns, tasks, allTasks, sprints, isOwner, canManageTask, assignSprint, saveSprint, remove, openTask } =
    useBoardContext();
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [creating, setCreating] = useState(false);

  const columnName = new Map(columns.map((column) => [column.id, column.name ?? `Column ${column.id}`]));
  const columnById = new Map(columns.map((column) => [column.id, column]));
  const sprintById = new Map(sprints.map((sprint) => [sprint.id, sprint]));
  const pickable = pickerOrder(sprints);
  const ordered = [...tasks].sort(
    (a, b) =>
      columns.findIndex((c) => c.id === a.columnId) - columns.findIndex((c) => c.id === b.columnId) ||
      a.position - b.position,
  );

  // While searching, only folders with matches are worth showing, and they are always open.
  const searching = tasks.length !== allTasks.length;
  const folders = sprintFolders(ordered, sprints).filter((folder) =>
    folder.sprint === null || searching ? folder.tasks.length > 0 : true,
  );
  const isClosed = (folder: SprintFolder) =>
    !searching && (folder.key in closed ? closed[folder.key] === true : folder.sprint?.status === "COMPLETED");
  const toggle = (folder: SprintFolder) => setClosed((current) => ({ ...current, [folder.key]: !isClosed(folder) }));
  const columnCount = isOwner ? 5 : 4;

  const sprintCell = (
    taskSprint: Sprint | undefined,
    title: string,
    sprintId: number | null,
    manage: boolean,
    run: (id: number | null) => void,
  ) => {
    if (sprints.length === 0) {
      return isOwner ? (
        <button className="button button-secondary button-small" type="button" onClick={() => setCreating(true)}>
          Add new sprint
        </button>
      ) : (
        <span className="task-sprint-text muted">No sprints</span>
      );
    }
    if (manage) {
      return (
        <select
          className="task-sprint"
          aria-label={`Sprint of ${title}`}
          value={sprintId ?? ""}
          onChange={(e) => run(e.target.value === "" ? null : Number(e.target.value))}
        >
          <option value="">No sprint</option>
          {pickable.map((item) => (
            <option key={item.id} value={item.id}>
              {sprintOptionLabel(item)}
            </option>
          ))}
        </select>
      );
    }
    return (
      <span className={taskSprint ? "task-sprint-text" : "task-sprint-text muted"}>
        {taskSprint ? sprintName(taskSprint) : "—"}
      </span>
    );
  };

  return (
    <>
      <div className="board-title">
        <div>
          <h1>{board.name ?? `Board ${board.id}`}</h1>
        </div>
        <span className="mono">{tasks.length} tasks</span>
      </div>

      {allTasks.length === 0 ? (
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
          {folders.map((folder) => {
            const open = !isClosed(folder);
            const name = folder.sprint ? sprintName(folder.sprint) : "No sprint";
            return (
              <tbody key={folder.key} className="folder" data-folder={folder.key}>
                <tr className="folder-row">
                  <th colSpan={columnCount} scope="colgroup">
                    <button className="folder-toggle" type="button" aria-expanded={open} onClick={() => toggle(folder)}>
                      <Icon name="chevron-down" size={16} />
                      <span className="folder-name">{name}</span>
                      {folder.sprint && <span className="folder-status mono">{STATUS_WORD[folder.sprint.status]}</span>}
                      {folder.sprint && (
                        <span className="folder-dates mono">
                          {formatDateRange(folder.sprint.startDate, folder.sprint.endDate)}
                        </span>
                      )}
                      <span className="folder-count mono">
                        {folder.tasks.length} {folder.tasks.length === 1 ? "task" : "tasks"}
                      </span>
                    </button>
                  </th>
                </tr>
                {open && folder.tasks.length === 0 && (
                  <tr className="folder-empty">
                    <td colSpan={columnCount} className="muted small">
                      No tasks in this sprint yet.
                    </td>
                  </tr>
                )}
                {open &&
                  folder.tasks.map((task) => {
                    const assignee = task.assignees[0]?.user;
                    const sprint = task.sprintId === null ? undefined : sprintById.get(task.sprintId);
                    const title = task.title ?? `Task ${task.id}`;
                    return (
                      <tr key={task.id}>
                        <td>
                          <span className="row-ref mono">{taskRef(board.code, task)}</span>
                          <button className="row-title" type="button" onClick={() => openTask(task.id)}>
                            {title}
                          </button>
                          {(task._count?.comments ?? 0) > 0 && (
                            <span className="row-comments mono" title={`${task._count?.comments} comments`}>
                              <Icon name="message" size={12} />
                              {task._count?.comments}
                            </span>
                          )}
                        </td>
                        <td>
                          {sprintCell(sprint, title, task.sprintId, canManageTask(task), (id) => void assignSprint(task, id))}
                        </td>
                        <td>
                          <span
                            className="status"
                            style={toneStyle(columnTone(columnById.get(task.columnId) ?? { id: 0, kind: "CUSTOM" }))}
                          >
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
            );
          })}
        </table>
      )}

      {!isOwner && <p className="muted small">Only the board owner can delete tasks.</p>}

      {creating && (
        <SprintDialog
          sprint={null}
          defaultName={`Sprint ${sprints.length + 1}`}
          onSave={(input) => saveSprint(null, input)}
          onClose={() => setCreating(false)}
        />
      )}
    </>
  );
}
