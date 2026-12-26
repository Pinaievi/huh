import { useState } from "react";
import { Link, NavLink, Outlet, useParams, useSearchParams } from "react-router-dom";
import { AppHeader } from "../../components/AppHeader";
import { Icon } from "../../components/Icon";
import { NewTaskDialog } from "../../components/NewTaskDialog";
import { NotFoundPanel } from "../../components/NotFoundPanel";
import { TaskDialog } from "../../components/TaskDialog";
import { useBoard } from "../../hooks/useBoard";
import type { BoardContext } from "../../hooks/useBoard";
import { sprintName } from "../../lib/sprints";
import { matchesTask } from "../../lib/taskRef";

export function BoardLayout() {
  const { boardId: rawId } = useParams();
  const boardId = Number(rawId);
  const {
    board,
    columns,
    tasks,
    members,
    sprints,
    activeSprint,
    isOwner,
    canManageTask,
    loading,
    loadError,
    notFound,
    actionError,
    add,
    remove,
    move,
    assignSprint,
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
    columnRules,
    reloadColumnRules,
    setCommentCount,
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

  const visibleTasks = query.trim() ? tasks.filter((task) => matchesTask(task, board?.code, query)) : tasks;

  const context: BoardContext | null = board
    ? {
        board,
        columns,
        tasks: visibleTasks,
        allTasks: tasks,
        isOwner,
        canManageTask,
        remove,
        move,
        assignSprint,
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
        activeSprint,
        saveSprint,
        setSprintStatus,
        deleteSprint,
        columnRules,
        reloadColumnRules,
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
          <NavLink to={`/boards/${boardId}/git`}>Git</NavLink>
          <NavLink to={`/boards/${boardId}/members`}>Members</NavLink>
        </nav>
        <div className="header-spacer" />
        <label className="search">
          <Icon name="search" />
          <input
            type="search"
            aria-label="Search tasks"
            placeholder="Search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <button
          className="button button-header"
          type="button"
          disabled={!board || columns.length === 0}
          onClick={() => setDialogOpen(true)}
        >
          <Icon name="plus" />
          New task
        </button>
      </AppHeader>

      <main className="board-main">
        <Link to="/" className="back-link">
          <Icon name="arrow-left" />
          All boards
        </Link>

        {loading && <p className="muted">Loading…</p>}
        {notFound && (
          <NotFoundPanel
            title="Board not found"
            text="It may have been deleted, or you are not a member of it."
            actionLabel="Back to your boards"
            to="/"
          />
        )}
        {loadError && !notFound && (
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
        <NewTaskDialog
          columns={columns}
          sprintName={activeSprint ? sprintName(activeSprint) : null}
          onCreate={add}
          onClose={() => setDialogOpen(false)}
        />
      )}

      {openTaskData && (
        <TaskDialog
          key={openTaskData.id}
          boardId={boardId}
          boardCode={board?.code}
          task={openTaskData}
          columns={columns}
          allTasks={tasks}
          members={members}
          sprints={sprints}
          isOwner={isOwner}
          canEdit={canManageTask(openTaskData)}
          canMove={canManageTask(openTaskData)}
          columnRules={columnRules}
          onClose={closeTask}
          onSave={saveTask}
          onMove={move}
          onCommentCount={setCommentCount}
        />
      )}
    </div>
  );
}
