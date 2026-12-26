import type { Commit, Repository } from "../api/github";

const GITHUB_URL = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\.git)?\/?$/;

export const isGithubUrl = (value: string): boolean => GITHUB_URL.test(value.trim());

export const repoName = (repo: Pick<Repository, "owner" | "name">): string =>
  `${repo.owner}/${repo.name}`;

export const shortSha = (sha: string): string => sha.slice(0, 7);

/** The commit's page on GitHub. Built from owner and name, so it can only ever point at github.com. */
export const commitUrl = (repo: Pick<Repository, "owner" | "name">, sha: string): string =>
  `https://github.com/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}/commit/${encodeURIComponent(sha)}`;

export function firstLine(message: string | null): string {
  const line = (message ?? "").split(/\r?\n/, 1)[0]?.trim() ?? "";
  return line === "" ? "(no message)" : line;
}

/** The largest page the server gives. */
export const UNLINKED_PAGE = 100;

/**
 * Which of the shown commits have no task. The server tells this only through its "unlinked"
 * list, so that list (newest first) is read until it has passed the oldest shown commit.
 */
export async function findUnlinked(
  shown: Commit[],
  fetchUnlinked: (offset: number, limit: number) => Promise<Commit[]>,
): Promise<Set<number>> {
  const found = new Set<number>();
  if (shown.length === 0) return found;
  const wanted = new Set(shown.map((commit) => commit.id));
  const oldest = Math.min(...shown.map((commit) => Date.parse(commit.committedAt ?? "")).filter(Number.isFinite));
  for (let offset = 0; ; offset += UNLINKED_PAGE) {
    const page = await fetchUnlinked(offset, UNLINKED_PAGE);
    for (const commit of page) if (wanted.has(commit.id)) found.add(commit.id);
    if (page.length < UNLINKED_PAGE || found.size === wanted.size) return found;
    // Strictly older: commits with the same time may come in either order.
    if (Date.parse(page[page.length - 1]?.committedAt ?? "") < oldest) return found;
  }
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function timeAgo(iso: string | null, now: number = Date.now()): string {
  if (!iso) return "never";
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return "never";
  const diff = Math.max(0, now - then);
  if (diff < MINUTE) return "just now";
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} min ago`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)} h ago`;
  return `${Math.floor(diff / DAY)} d ago`;
}

export function formatWhen(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const day = date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const time = date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
  return `${day}, ${time}`;
}
