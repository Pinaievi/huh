import type { TaskComment } from "../api/comments";

/** The server refuses longer comments. */
export const COMMENT_MAX = 5000;

/** The counter under the box appears this close to the limit. */
export const COMMENT_WARN = COMMENT_MAX - 500;

export function commentAuthor(comment: TaskComment): string {
  return comment.author ? (comment.author.username ?? comment.author.email) : "Deleted user";
}

/** Saving sets both times together; a later edit moves only `updatedAt`. */
export function wasEdited(comment: TaskComment): boolean {
  return Date.parse(comment.updatedAt) - Date.parse(comment.createdAt) > 1000;
}

/** Mirrors the server: only the author edits a comment. */
export const canEditComment = (comment: TaskComment, userId: number | null): boolean =>
  userId !== null && comment.authorId === userId;

/** Mirrors the server: the author or the board owner deletes a comment. */
export const canDeleteComment = (comment: TaskComment, userId: number | null, isOwner: boolean): boolean =>
  isOwner || canEditComment(comment, userId);

/** What is wrong with a comment before it is sent, or null when it can go. */
export function commentProblem(text: string): string | null {
  const body = text.trim();
  if (!body) return "Write something first.";
  if (body.length > COMMENT_MAX) return `A comment can be at most ${COMMENT_MAX} characters.`;
  return null;
}
