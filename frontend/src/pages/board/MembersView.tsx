import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import type { Member } from "../../api/boards";
import { useBoardContext } from "../../hooks/useBoard";

const nameOf = (user: { username: string | null; email: string }) => user.username ?? user.email;

const taskLabel = (count: number) => `${count} ${count === 1 ? "task" : "tasks"}`;

export function MembersView() {
  const {
    board,
    members,
    allTasks,
    isOwner,
    currentUserId,
    addMember,
    changeRole,
    removeMember,
    setAllowEditOthers,
  } = useBoardContext();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const invite = async (event: FormEvent) => {
    event.preventDefault();
    const value = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(value)) {
      setEmailError("Enter a valid email address.");
      return;
    }
    setEmailError(null);
    setAdding(true);
    const error = await addMember(value);
    setAdding(false);
    if (error) setEmailError(error);
    else setEmail("");
  };

  const onRoleChange = (member: Member, role: Member["role"]) => {
    if (role === "OWNER") {
      const ok = window.confirm(
        `Make ${nameOf(member.user)} the board owner? You will become a regular member.`,
      );
      if (!ok) return;
    }
    void changeRole(member, role);
  };

  const onRemove = async (member: Member) => {
    const self = member.userId === currentUserId;
    const ok = window.confirm(
      self ? "Leave this board?" : `Remove ${nameOf(member.user)} from this board?`,
    );
    if (!ok) return;
    if ((await removeMember(member)) && self) navigate("/");
  };

  return (
    <div className="members-layout">
      <div className="members-main">
        <div>
          <div className="eyebrow">{board.name ?? `Board ${board.id}`}</div>
          <h1 className="page-title">Members</h1>
        </div>

        {isOwner ? (
          <form className="invite-form" onSubmit={invite} noValidate>
            <div className="field invite-email">
              <label htmlFor="invite-email">Invite by email</label>
              <input
                id="invite-email"
                type="email"
                placeholder="name@team.com"
                value={email}
                aria-invalid={emailError ? true : undefined}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <button className="button invite-button" type="submit" disabled={adding || !email.trim()}>
              {adding ? "Adding…" : "Add member"}
            </button>
            {emailError && (
              <p className="field-error invite-error" role="alert">
                {emailError}
              </p>
            )}
          </form>
        ) : (
          <p className="muted small">Only the board owner can add members and change roles.</p>
        )}

        <section>
          <div className="list-heading">
            <h2>Board members</h2>
            <span className="mono">{members.length}</span>
          </div>
          <div className="member-list">
            {members.map((member) => {
              const name = nameOf(member.user);
              const self = member.userId === currentUserId;
              const tasks = allTasks.filter((task) =>
                task.assignees.some((a) => a.userId === member.userId),
              ).length;
              const canRemove = member.role !== "OWNER" && (isOwner || self);

              return (
                <div key={member.id} className="member-row" data-member-id={member.id}>
                  <span className="member-avatar">{name.charAt(0).toUpperCase()}</span>
                  <div className="member-info">
                    <div className="member-name">
                      {name}
                      {self ? " (you)" : ""}
                    </div>
                    <div className="member-email">{member.user.email}</div>
                  </div>
                  <span className="mono member-tasks">{taskLabel(tasks)}</span>
                  <select
                    className="member-role"
                    aria-label={`Role of ${name}`}
                    value={member.role}
                    disabled={!isOwner || member.role === "OWNER"}
                    onChange={(e) => onRoleChange(member, e.target.value as Member["role"])}
                  >
                    <option value="MEMBER">Member</option>
                    <option value="OWNER">Owner</option>
                  </select>
                  <button
                    className="member-remove"
                    type="button"
                    aria-label={self && member.role !== "OWNER" ? "Leave board" : `Remove ${name}`}
                    disabled={!canRemove}
                    onClick={() => void onRemove(member)}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
                      <path d="M5 5l14 14M19 5L5 19" />
                    </svg>
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <section>
          <div className="list-heading">
            <h2>Pending invites</h2>
            <span className="mono">0</span>
          </div>
          <div className="member-list">
            <p className="muted small member-empty">
              No pending invites. Invitations for people without an account are not available yet.
            </p>
          </div>
        </section>
      </div>

      <div className="side-column">
      <aside className="roles-panel">
        <div className="roles-title">Roles</div>
        <div className="role-item">
          <div className="role-name">Owner</div>
          <div className="role-text">
            Full access. Manages members, columns, sprints and settings, and can delete tasks.
          </div>
        </div>
        <div className="role-item">
          <div className="role-name">Member</div>
          <div className="role-text">
            Creates tasks. Edits and moves cards when the board allows members to edit.
          </div>
        </div>
      </aside>

      <section className="roles-panel" aria-label="Board settings">
        <div className="roles-title">Settings</div>
        <div className="role-item">
          <label className="setting">
            <input
              type="checkbox"
              checked={board.allowEditOthers}
              disabled={!isOwner}
              onChange={(e) => void setAllowEditOthers(e.target.checked)}
            />
            <span>Members can edit and move tasks</span>
          </label>
          <div className="role-text">
            {isOwner
              ? "When off, only the owner can edit tasks, move cards and assign people."
              : "Only the board owner can change this."}
          </div>
        </div>
      </section>
      </div>
    </div>
  );
}
