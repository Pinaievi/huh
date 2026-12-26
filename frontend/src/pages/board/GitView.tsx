import { useState } from "react";
import type { FormEvent } from "react";
import type { Commit, Repository } from "../../api/github";
import type { Task } from "../../api/tasks";
import { CommitSha } from "../../components/CommitSha";
import { Icon } from "../../components/Icon";
import { LinkCommitDialog } from "../../components/LinkCommitDialog";
import { TokenDialog } from "../../components/TokenDialog";
import { useBoardContext } from "../../hooks/useBoard";
import { useGit } from "../../hooks/useGit";
import type { ListedCommit } from "../../hooks/useGit";
import { firstLine, formatWhen, isGithubUrl, repoName, shortSha, timeAgo } from "../../lib/git";
import { referencedTasks, taskRef } from "../../lib/taskRef";
import { toneStyle, userTone } from "../../lib/tone";

const STATUS_TONE: Record<Repository["status"], string> = {
  ACTIVE: "#5ee6a8",
  ERROR: "#e5484d",
};

/** How many task codes a linked commit shows before "+2". */
const SHOWN_TASKS = 2;

const STATUS_LABEL: Record<Repository["status"], string> = {
  ACTIVE: "Syncing",
  ERROR: "Needs attention",
};

export function GitView() {
  const { board, isOwner, allTasks, openTask } = useBoardContext();
  const git = useGit(board.id);
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [tokenFor, setTokenFor] = useState<Repository | null>(null);
  const [linking, setLinking] = useState<Commit | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const connect = async (event: FormEvent) => {
    event.preventDefault();
    if (!isGithubUrl(url)) {
      setFormError("Enter a repository URL like https://github.com/owner/repo.");
      return;
    }
    setFormError(null);
    setConnecting(true);
    const failure = await git.connect(url, token.trim());
    setConnecting(false);
    if (failure) {
      setFormError(failure);
    } else {
      setUrl("");
      setToken("");
    }
  };

  const disconnect = (repository: Repository) => {
    const ok = window.confirm(
      `Disconnect ${repoName(repository)}? The webhook is removed from GitHub and the imported commits are deleted.`,
    );
    if (ok) void git.disconnect(repository);
  };

  const repositories = git.repositories ?? [];

  // The tasks of a linked commit, as the server lists them. An older server does not, so then the task
  // codes in the message stand in for them.
  const tasksOf = (commit: ListedCommit): Task[] => {
    if (!commit.links) return referencedTasks(commit.message, board.code, allTasks);
    const ids = commit.links.map((link) => link.taskId);
    return allTasks
      .filter((task) => ids.includes(task.id))
      .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  };

  return (
    <div className="members-layout">
      <div className="members-main">
        <div>
          <div className="eyebrow">{board.name ?? `Board ${board.id}`}</div>
          <h1 className="page-title">Git</h1>
        </div>

        {isOwner ? (
          <form className="invite-form" onSubmit={connect} noValidate>
            <div className="field invite-email">
              <label htmlFor="git-url">Connect a repository</label>
              <input
                id="git-url"
                type="url"
                placeholder="https://github.com/owner/repo"
                value={url}
                aria-invalid={formError ? true : undefined}
                onChange={(e) => setUrl(e.target.value)}
              />
            </div>
            <div className="field git-token">
              <label htmlFor="git-token">Access token</label>
              <input
                id="git-token"
                type="password"
                autoComplete="off"
                placeholder="ghp_…"
                value={token}
                onChange={(e) => setToken(e.target.value)}
              />
            </div>
            <button
              className="button invite-button"
              type="submit"
              disabled={connecting || !url.trim() || !token.trim()}
            >
              {connecting ? "Connecting…" : "Connect"}
            </button>
            {formError && (
              <p className="field-error invite-error" role="alert">
                {formError}
              </p>
            )}
            <p className="muted small invite-error">
              The token needs read access to the repository contents and permission to manage its webhooks. It is
              stored encrypted and never shown again.
            </p>
          </form>
        ) : (
          <p className="muted small">Only the board owner can connect repositories.</p>
        )}

        {git.loadError && (
          <p className="form-error" role="alert">
            {git.loadError}
          </p>
        )}
        {git.actionError && (
          <p className="form-error" role="alert">
            {git.actionError}
          </p>
        )}

        <section aria-label="Repositories">
          <div className="list-heading">
            <h2>Repositories</h2>
            <span className="mono">{repositories.length}</span>
          </div>
          <div className="member-list">
            {git.repositories === null && <p className="muted small member-empty">Loading…</p>}
            {git.repositories !== null && repositories.length === 0 && (
              <p className="muted small member-empty">
                {isOwner
                  ? "No repositories yet. Connect one above to see its commits here."
                  : "The owner has not connected a repository yet."}
              </p>
            )}
            {repositories.map((repository) => {
              const selected = git.selected?.id === repository.id;
              return (
                <div
                  key={repository.id}
                  className="git-row"
                  data-repository-id={repository.id}
                  data-selected={selected ? "true" : undefined}
                  onClick={() => git.select(repository.id)}
                >
                  <div className="git-repo-main">
                    <div className="git-repo-top">
                      <button
                        className="row-title"
                        type="button"
                        aria-pressed={selected}
                        onClick={() => git.select(repository.id)}
                      >
                        {repoName(repository)}
                      </button>
                      <span className="status-badge" style={toneStyle(STATUS_TONE[repository.status])}>
                        {STATUS_LABEL[repository.status]}
                      </span>
                    </div>
                    <div className="mono git-repo-meta">
                      {repository.defaultBranch ?? "no default branch"} · synced {timeAgo(repository.lastSyncedAt)}
                    </div>
                    {repository.lastSyncError && (
                      <div className="git-repo-error" role="status">
                        {repository.lastSyncError}
                      </div>
                    )}
                  </div>
                  <div className="git-actions" onClick={(event) => event.stopPropagation()}>
                    <a
                      className="button button-secondary button-small"
                      href={repository.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open
                    </a>
                    {isOwner && (
                      <>
                        <button
                          className={`button button-small${repository.status === "ERROR" ? "" : " button-secondary"}`}
                          type="button"
                          onClick={() => setTokenFor(repository)}
                        >
                          Update token
                        </button>
                        <button
                          className="member-remove"
                          type="button"
                          aria-label={`Disconnect ${repoName(repository)}`}
                          onClick={() => disconnect(repository)}
                        >
                          <Icon name="x" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {git.selected && (
          <section aria-label="Commits">
            <div className="list-heading commit-toolbar">
              <h2>Commits</h2>
              <span className="mono">{repoName(git.selected)}</span>
              <span className="header-spacer" />
              <label className="setting">
                <input
                  type="checkbox"
                  checked={git.unlinkedOnly}
                  onChange={(e) => git.setUnlinkedOnly(e.target.checked)}
                />
                <span>Only commits without a task</span>
              </label>
            </div>

            {notice && (
              <p className="muted small commit-notice" role="status">
                {notice}
              </p>
            )}
            {git.commitsError && (
              <p className="form-error" role="alert">
                {git.commitsError}
              </p>
            )}

            <div className="member-list">
              {!git.commitsLoading && !git.commitsError && git.commits.length === 0 && (
                <p className="muted small member-empty">
                  {git.unlinkedOnly
                    ? "Every commit is linked to a task."
                    : "No commits yet. New commits appear after the next push or sync."}
                </p>
              )}
              {git.commits.map((commit) => (
                <div key={commit.id} className="commit-row" data-commit-id={commit.id}>
                  <CommitSha
                    className="commit-sha"
                    sha={commit.sha}
                    repository={repositories.find((repository) => repository.id === commit.repositoryId)}
                  />
                  <div className="commit-body">
                    <div className="commit-message" title={commit.message ?? undefined}>
                      {firstLine(commit.message)}
                    </div>
                    <div className="commit-meta">
                      {commit.authorUserId !== null && (
                        <span className="commit-author-dot" style={toneStyle(userTone(commit.authorUserId))} />
                      )}
                      <span>{commit.authorName ?? "Unknown author"}</span>
                      <span className="mono">{formatWhen(commit.committedAt)}</span>
                    </div>
                  </div>
                  {commit.linked ? (
                    <span className="commit-linked">
                      <span className="status-badge" style={toneStyle(STATUS_TONE.ACTIVE)}>
                        Linked
                      </span>
                      {tasksOf(commit)
                        .slice(0, SHOWN_TASKS)
                        .map((task) => (
                          <button
                            key={task.id}
                            className="commit-task mono"
                            type="button"
                            title={`Open ${task.title ?? taskRef(board.code, task)}`}
                            onClick={() => openTask(task.id)}
                          >
                            {taskRef(board.code, task)}
                          </button>
                        ))}
                      {tasksOf(commit).length > SHOWN_TASKS && (
                        <span
                          className="commit-task-more mono"
                          title={tasksOf(commit)
                            .slice(SHOWN_TASKS)
                            .map((task) => taskRef(board.code, task))
                            .join(", ")}
                        >
                          +{tasksOf(commit).length - SHOWN_TASKS}
                        </span>
                      )}
                    </span>
                  ) : (
                    <button
                      className="button button-secondary button-small"
                      type="button"
                      disabled={allTasks.length === 0}
                      onClick={() => {
                        setNotice(null);
                        setLinking(commit);
                      }}
                    >
                      Link to task
                    </button>
                  )}
                </div>
              ))}
              {git.commitsLoading && <p className="muted small member-empty">Loading…</p>}
              {git.hasMore && !git.commitsLoading && (
                <div className="git-more">
                  <button className="button button-secondary button-small" type="button" onClick={git.loadMore}>
                    Load more
                  </button>
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      <div className="side-column">
        <aside className="roles-panel">
          <div className="roles-title">How commits are linked</div>
          <div className="role-item">
            <div className="role-name">Mention a task</div>
            <div className="role-text">
              Write the task code in a commit message, for example{" "}
              <span className="mono">fix login {board.code}-12</span>, and the commit is attached to task{" "}
              {board.code}-12 on this board. Every task shows its code on its card and in its window.
            </div>
          </div>
          <div className="role-item">
            <div className="role-name">Link by hand</div>
            <div className="role-text">
              Use “Link to task” for commits that do not mention one. Commits that have a task are marked “Linked” and
              show up in the task window.
            </div>
          </div>
          <div className="role-item">
            <div className="role-name">Staying in sync</div>
            <div className="role-text">
              Pushes arrive through a webhook, and every repository is also checked regularly in case one is missed. If the token
              stops working, the repository is marked and you can update the token here.
            </div>
          </div>
        </aside>
      </div>

      {tokenFor && (
        <TokenDialog
          key={tokenFor.id}
          repositoryName={repoName(tokenFor)}
          onSave={(accessToken) => git.updateToken(tokenFor, accessToken)}
          onClose={() => setTokenFor(null)}
        />
      )}

      {linking && (
        <LinkCommitDialog
          key={linking.id}
          commit={linking}
          boardCode={board.code}
          tasks={allTasks}
          onLink={async (taskId) => {
            const failure = await git.link(linking, taskId);
            const task = allTasks.find((item) => item.id === taskId);
            if (!failure) setNotice(`Linked ${shortSha(linking.sha)} to ${task ? taskRef(board.code, task) : "the task"}.`);
            return failure;
          }}
          onClose={() => setLinking(null)}
        />
      )}
    </div>
  );
}
