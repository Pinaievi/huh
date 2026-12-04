import { BadRequestException } from "@nestjs/common";
import { IncomingCommit } from "../types/index.js";

const GITHUB_REPO_URL =
  /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/;

export function headerValue(
  value: string | string[] | undefined,
): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }

  return value;
}

export function parseGithubRepoUrl(url: string): {
  owner: string;
  name: string;
} {
  const match = GITHUB_REPO_URL.exec(url.trim());
  const owner = match?.[1];
  const name = match?.[2];
  if (!owner || !name) {
    throw new BadRequestException(
      "URL must look like https://github.com/owner/repo",
    );
  }

  return { owner, name };
}

export function extractTaskReferences(
  message: string | null,
  boardCode: string,
): number[] {
  if (!message) {
    return [];
  }
  const escapedCode = boardCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const ids = new Set<number>();
  const prefixed = new RegExp(`\\b${escapedCode}-(\\d+)\\b`, "gi");
  for (const match of message.matchAll(prefixed)) {
    const raw = match[1];
    const id = raw ? Number(raw) : NaN;
    if (Number.isInteger(id) && id > 0) {
      ids.add(id);
    }
  }
  return [...ids];
}

export function isTruncated(payload: unknown): boolean {
  if (typeof payload !== "object" || payload === null) {
    return false;
  }

  const record = payload as Record<string, unknown>;
  return (
    typeof record.size === "number" &&
    Array.isArray(record.commits) &&
    record.commits.length < record.size
  );
}

export function readPushCommits(payload: unknown): IncomingCommit[] {
  if (typeof payload !== "object" || payload === null) {
    return [];
  }

  const commits = (payload as Record<string, unknown>).commits;
  if (!Array.isArray(commits)) {
    return [];
  }

  return commits.flatMap((item) => {
    const sha = readString(item, "id");
    if (!sha) {
      return [];
    }

    const author = readObject(item, "author");
    const timestamp = readString(item, "timestamp");
    const committedAt = timestamp ? new Date(timestamp) : null;

    return [
      {
        sha,
        message: readString(item, "message"),
        authorName: readString(author, "name"),
        authorEmail: readString(author, "email"),
        committedAt:
          committedAt && !Number.isNaN(committedAt.getTime())
            ? committedAt
            : null,
      },
    ];
  });
}

export function readRepositoryId(payload: unknown): number | null {
  const nested = readObject(payload, "repository");
  if (!nested) {
    return null;
  }

  const raw = nested.id;
  return typeof raw === "number" && Number.isInteger(raw) ? raw : null;
}

export function readRateLimitReset(response: Response): Date | null {
  if (response.status !== 403 && response.status !== 429) {
    return null;
  }

  const remaining = response.headers.get("x-ratelimit-remaining");
  const reset = response.headers.get("x-ratelimit-reset");
  if (remaining === "0" && reset) {
    const seconds = Number(reset);
    if (Number.isFinite(seconds)) {
      return new Date(seconds * 1000);
    }
  }

  const retryAfter = response.headers.get("retry-after");
  if (!retryAfter) {
    return response.status === 429 ? new Date(Date.now() + 60_000) : null;
  }

  const seconds = Number(retryAfter);
  if (Number.isFinite(seconds)) {
    return new Date(Date.now() + seconds * 1000);
  }

  const date = new Date(retryAfter);
  if (!Number.isNaN(date.getTime())) {
    return date;
  }

  return new Date(Date.now() + 60_000);
}

export async function readGithubError(response: Response): Promise<{
  message: string;
  errors: unknown[];
}> {
  const fallback = `GitHub request failed with status ${response.status}`;
  try {
    const body: unknown = await response.json();
    const message = readString(body, "message");
    const errors = readErrorList(body);
    const details = errors.flatMap((error) => {
      const detail = formatGithubError(error);
      return detail ? [detail] : [];
    });
    if (message && details.length > 0) {
      return { message: `${message}: ${details.join("; ")}`, errors };
    }
    if (message) {
      return { message, errors };
    }
    if (details.length > 0) {
      return { message: details.join("; "), errors };
    }
  } catch {
    return { message: fallback, errors: [] };
  }

  return { message: fallback, errors: [] };
}

export function nextLink(header: string | null): string | null {
  if (!header) {
    return null;
  }

  for (const part of header.split(",")) {
    const match = /<([^>]+)>;\s*rel="next"/.exec(part);
    const url = match?.[1];
    if (url) {
      return url;
    }
  }

  return null;
}

export function parseApiCommit(value: unknown): IncomingCommit | null {
  const sha = readString(value, "sha");
  if (!sha) {
    return null;
  }

  const commit = readObject(value, "commit");
  const author = commit ? readObject(commit, "author") : null;
  const committer = commit ? readObject(commit, "committer") : null;

  return {
    sha,
    message: commit ? readString(commit, "message") : null,
    authorName:
      (author ? readString(author, "name") : null) ??
      (committer ? readString(committer, "name") : null),
    authorEmail:
      (author ? readString(author, "email") : null) ??
      (committer ? readString(committer, "email") : null),
    committedAt: parseDate(committer ? readString(committer, "date") : null),
  };
}

export function readObject(
  value: unknown,
  key: string,
): Record<string, unknown> | null {
  if (!isRecord(value) || !(key in value)) {
    return null;
  }

  const nested = value[key];
  return isRecord(nested) ? nested : null;
}

export function readString(value: unknown, key: string): string | null {
  if (!isRecord(value) || !(key in value)) {
    return null;
  }

  const nested = value[key];
  return typeof nested === "string" ? nested : null;
}

export function readNumber(value: unknown, key: string): number | null {
  if (!isRecord(value) || !(key in value)) {
    return null;
  }

  const nested = value[key];
  return typeof nested === "number" && Number.isInteger(nested) ? nested : null;
}

function readErrorList(body: unknown): unknown[] {
  if (!isRecord(body) || !Array.isArray(body.errors)) {
    return [];
  }

  return body.errors;
}

function formatGithubError(error: unknown): string | null {
  if (typeof error === "string") {
    const message = error.trim();
    return message || null;
  }
  if (!isRecord(error)) {
    return null;
  }

  const message = typeof error.message === "string" ? error.message.trim() : "";
  const field = typeof error.field === "string" ? error.field.trim() : "";
  if (field && message) {
    return `${field}: ${message}`;
  }
  if (message) {
    return message;
  }

  const code = typeof error.code === "string" ? error.code.trim() : "";
  const resource =
    typeof error.resource === "string" ? error.resource.trim() : "";
  const summary = [resource, field, code].filter(Boolean).join(" ");
  return summary || null;
}

function parseDate(value: string | null): Date | null {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
