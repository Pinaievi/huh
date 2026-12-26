import { describe, expect, it } from "vitest";
import type { TaskComment } from "../api/comments";
import { canDeleteComment, canEditComment, commentAuthor, commentProblem, COMMENT_MAX, wasEdited } from "./comments";

const comment = (over: Partial<TaskComment> = {}): TaskComment => ({
  id: 1,
  taskId: 7,
  authorId: 3,
  body: "Looks good",
  createdAt: "2026-12-05T10:00:00.000Z",
  updatedAt: "2026-12-05T10:00:00.010Z",
  author: { id: 3, username: "ann", email: "ann@t.io" },
  ...over,
});

describe("commentAuthor", () => {
  it("prefers the username, then the e-mail", () => {
    expect(commentAuthor(comment())).toBe("ann");
    expect(commentAuthor(comment({ author: { id: 3, username: null, email: "ann@t.io" } }))).toBe("ann@t.io");
  });

  it("names a deleted account", () => {
    expect(commentAuthor(comment({ authorId: null, author: null }))).toBe("Deleted user");
  });
});

describe("wasEdited", () => {
  it("ignores the milliseconds between the two times on creation", () => {
    expect(wasEdited(comment())).toBe(false);
  });

  it("sees a later edit", () => {
    expect(wasEdited(comment({ updatedAt: "2026-12-05T10:05:00.000Z" }))).toBe(true);
  });
});

describe("comment rights", () => {
  it("lets only the author edit", () => {
    expect(canEditComment(comment(), 3)).toBe(true);
    expect(canEditComment(comment(), 4)).toBe(false);
    expect(canEditComment(comment({ authorId: null, author: null }), null)).toBe(false);
  });

  it("lets the author or the owner delete", () => {
    expect(canDeleteComment(comment(), 3, false)).toBe(true);
    expect(canDeleteComment(comment(), 4, true)).toBe(true);
    expect(canDeleteComment(comment(), 4, false)).toBe(false);
  });
});

describe("commentProblem", () => {
  it("refuses empty and too long comments, counting without the edges", () => {
    expect(commentProblem("   \n ")).toBe("Write something first.");
    expect(commentProblem(` ${"a".repeat(COMMENT_MAX)} `)).toBeNull();
    expect(commentProblem("a".repeat(COMMENT_MAX + 1))).toMatch(/at most/);
  });
});
