import { useState } from "react";
import { Link, NavLink, Outlet, useParams, useSearchParams } from "react-router-dom";
import { AppHeader } from "../../components/AppHeader";
import { NewTaskDialog } from "../../components/NewTaskDialog";
import { TaskDialog } from "../../components/TaskDialog";
import { useBoard } from "../../hooks/useBoard";
import type { BoardContext } from "../../hooks/useBoard";

export function BoardLayout() {
  const { boardId: rawId } = useParams();
  const boardId = Number(rawId);
  const {
    board,
    columns,
    tasks,
    members,
    sprints,
    isOwner,
    canMove,
    loading,
    loadError,
    actionError,
    add,
    remove,
    move,
    saveTask,
    addColumn,
    renameColumn,
    deleteColumn,
    moveColumn,
    moveColumnToIndex,
    addMember,
    changeRole,
    removeMember,
    setAllowEditOthers,
    saveSprint,
    setSprintStatus,
    deleteSprint,
    currentUserId,
  } = useBoard(boardId);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [params, setParams] = useSearchParams();

  const openId = Number(params.get("task"));
  const openTaskData = Number.isInteger(openId) ? tasks.find((task) => task.id === openId) : undefined;

  const openTask = (taskId: number) =>
    setParams(
      (current) => {
        current.set("task", String(taskId));
        return current;
      },
      { replace: false },
    );

  const closeTask = () =>
    setParams(
      (current) => {
        current.delete("task");
        return current;
      },
      { replace: true },
    );

  const needle = query.trim().toLowerCase();
  const visibleTasks = needle
    ? tasks.filter((task) => (task.title ?? "").toLowerCase().includes(needle))
    : tasks;

  const context: BoardContext | null = board
    ? {
        board,
        columns,
        tasks: visibleTasks,
        allTasks: tasks,
        isOwner,
        canMove,
        remove,
        move,
        openTask,
        canManageColumns: isOwner,
        addColumn,
        renameColumn,
        deleteColumn,
        moveColumn,
        moveColumnToIndex,
        members,
        currentUserId,
        addMember,
        changeRole,
        removeMember,
        setAllowEditOthers,
        sprints,
        saveSprint,
        setSprintStatus,
        deleteSprint,
      }
    : null;

  return (
    <div className="app">
      <AppHeader>
        <nav className="main-nav" aria-label="Board views">
          <NavLink to={`/boards/${boardId}`} end>
            Board
          </NavLink>
          <NavLink to={`/boards/${boardId}/list`}>List</NavLink>
          <NavLink to={`/boards/${boardId}/sprints`}>Sprints</NavLink>
          <span className="nav-disabled" aria-disabled="true" title="Coming soon">
            Git
          </span>
          <NavLink to={`/boards/${boardId}/members`}>Members</NavLink>
        </nav>
        <div className="header-spacer" />
        <input
          className="search"
          type="search"
          aria-label="Search tasks"
          placeholder="Search tasks"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button className="icon-button" type="button" aria-label="Notifications" disabled title="Coming soon">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" aria-hidden="true">
            <path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8" />
            <path d="M10 20a2 2 0 0 0 4 0" />
          </svg>
        </button>
        <button
          className="button button-header"
          type="button"
          disabled={!board || columns.length === 0}
          onClick={() => setDialogOpen(true)}
        >
          + New task
        </button>
      </AppHeader>

      <main className="board-main">
        <Link to="/" className="back-link">
          ← All boards
        </Link>

        {loading && <p className="muted">Loading…</p>}
        {loadError && (
          <p className="form-error" role="alert">
            {loadError}
          </p>
        )}
        {actionError && (
          <p className="form-error" role="alert">
            {actionError}
          </p>
        )}

        {context && <Outlet context={context} />}
      </main>

      {dialogOpen && (
        <NewTaskDialog columns={columns} onCreate={add} onClose={() => setDialogOpen(false)} />
      )}

      {openTaskData && (
        <TaskDialog
          key={openTaskData.id}
          task={openTaskData}
          columns={columns}
          allTasks={tasks}
          members={members}
          sprints={sprints}
          isOwner={isOwner}
          canEdit={isOwner || board?.allowEditOthers === true}
          canMove={canMove}
          onClose={closeTask}
          onSave={saveTask}
          onMove={move}
        />
      )}
    </div>
  );
}
