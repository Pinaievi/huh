import { describe, expect, it } from "vitest";
import { commitUrl, findUnlinked, firstLine, formatWhen, isGithubUrl, repoName, shortSha, timeAgo } from "./git";

describe("isGithubUrl", () => {
  it("accepts repository urls", () => {
    expect(isGithubUrl("https://github.com/octocat/Hello-World")).toBe(true);
    expect(isGithubUrl("  https://github.com/octocat/Hello-World.git ")).toBe(true);
    expect(isGithubUrl("https://github.com/octocat/Hello-World/")).toBe(true);
  });

  it("rejects everything else", () => {
    expect(isGithubUrl("http://github.com/octocat/Hello-World")).toBe(false);
    expect(isGithubUrl("https://github.com/octocat")).toBe(false);
    expect(isGithubUrl("https://gitlab.com/octocat/Hello-World")).toBe(false);
    expect(isGithubUrl("https://github.com/octocat/Hello-World/issues")).toBe(false);
    expect(isGithubUrl("")).toBe(false);
  });
});

describe("commit text", () => {
  it("shortens a sha", () => {
    expect(shortSha("0123456789abcdef")).toBe("0123456");
    expect(shortSha("abc")).toBe("abc");
  });

  it("links to the commit on GitHub with the full sha", () => {
    expect(commitUrl({ owner: "octocat", name: "Hello-World" }, "0123456789abcdef")).toBe(
      "https://github.com/octocat/Hello-World/commit/0123456789abcdef",
    );
  });

  it("takes the first line of a message", () => {
    expect(firstLine("fix login #12\n\nlonger body")).toBe("fix login #12");
    expect(firstLine("windows line\r\nbody")).toBe("windows line");
    expect(firstLine("")).toBe("(no message)");
    expect(firstLine(null)).toBe("(no message)");
  });

  it("names a repository", () => {
    expect(repoName({ owner: "octocat", name: "Hello-World" })).toBe("octocat/Hello-World");
  });
});

describe("time", () => {
  const now = Date.parse("2026-11-16T12:00:00Z");

  it("formats relative time", () => {
    expect(timeAgo(null, now)).toBe("never");
    expect(timeAgo("garbage", now)).toBe("never");
    expect(timeAgo("2026-11-16T11:59:40Z", now)).toBe("just now");
    expect(timeAgo("2026-11-16T11:55:00Z", now)).toBe("5 min ago");
    expect(timeAgo("2026-11-16T09:00:00Z", now)).toBe("3 h ago");
    expect(timeAgo("2026-11-13T12:00:00Z", now)).toBe("3 d ago");
    expect(timeAgo("2026-11-17T12:00:00Z", now)).toBe("just now");
  });

  it("formats a missing date", () => {
    expect(formatWhen(null)).toBe("—");
    expect(formatWhen("garbage")).toBe("—");
    expect(formatWhen("2026-11-10T10:00:00Z")).toMatch(/^Nov 1\d, \d{2}:\d{2}$/);
  });
});

describe("findUnlinked", () => {
  // Newest first, one minute apart, like the server's list.
  const commit = (id: number) => ({
    id,
    repositoryId: 1,
    sha: String(id),
    message: null,
    authorName: null,
    authorUserId: null,
    committedAt: new Date(Date.UTC(2026, 11, 1) - id * 60_000).toISOString(),
  });
  const server = (ids: number[]) => {
    const calls: number[] = [];
    const fetch = async (offset: number, limit: number) => {
      calls.push(offset);
      return ids.slice(offset, offset + limit).map(commit);
    };
    return { calls, fetch };
  };

  it("returns the shown commits that are in the unlinked list", async () => {
    const { fetch } = server([2, 4]);
    expect([...(await findUnlinked([1, 2, 3, 4].map(commit), fetch))]).toEqual([2, 4]);
  });

  it("reads further pages only until it passes the oldest shown commit", async () => {
    const ids = Array.from({ length: 400 }, (_, i) => i + 1);
    const first = server(ids);
    expect((await findUnlinked([commit(5), commit(500)], first.fetch)).has(5)).toBe(true);
    expect(first.calls).toEqual([0, 100, 200, 300, 400]);
    const second = server(ids);
    await findUnlinked([commit(0), commit(150)], second.fetch);
    expect(second.calls).toEqual([0, 100]);
  });

  it("asks nothing when nothing is shown", async () => {
    const { calls, fetch } = server([1]);
    expect((await findUnlinked([], fetch)).size).toBe(0);
    expect(calls).toEqual([]);
  });
});
