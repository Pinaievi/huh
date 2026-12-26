/** The server reminds about a deadline this long before it, so the site highlights the same window. */
const SOON_MS = 24 * 60 * 60 * 1000;

/** A deadline entered without a time lasts until the end of that day. */
const END_OF_DAY = "23:59";

export type DeadlineState = "done" | "overdue" | "soon" | "later";

export function deadlineState(
  deadline: string | null,
  completedAt: string | null,
  now: number = Date.now(),
): DeadlineState | null {
  if (!deadline) return null;
  const end = Date.parse(deadline);
  if (Number.isNaN(end)) return null;
  if (completedAt) return "done";
  if (end <= now) return "overdue";
  return end - now <= SOON_MS ? "soon" : "later";
}

/** "Dec 5, 18:00" in the reader's time zone; the year is added when it is not the current one. */
export function formatDeadline(deadline: string | null, now: number = Date.now()): string {
  if (!deadline) return "—";
  const date = new Date(deadline);
  if (Number.isNaN(date.getTime())) return "—";
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  const day = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
  const time = date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return `${day}, ${time}`;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** The values of a date and a time field for a stored deadline, in local time. */
export function toDeadlineInputs(deadline: string | null): { date: string; time: string } {
  const value = deadline ? new Date(deadline) : null;
  if (!value || Number.isNaN(value.getTime())) return { date: "", time: "" };
  return {
    date: `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`,
    time: `${pad(value.getHours())}:${pad(value.getMinutes())}`,
  };
}

/**
 * The deadline to store for the two fields: `null` without a date, and `undefined` when they
 * do not make a date. The server accepts only the UTC form that `toISOString` gives.
 */
export function fromDeadlineInputs(date: string, time: string): string | null | undefined {
  if (!date) return time ? undefined : null;
  const value = new Date(`${date}T${time || END_OF_DAY}`);
  return Number.isNaN(value.getTime()) ? undefined : value.toISOString();
}
