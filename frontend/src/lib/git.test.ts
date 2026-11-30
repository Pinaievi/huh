import { describe, expect, it } from "vitest";
import { commitUrl, firstLine, formatWhen, isGithubUrl, repoName, shortSha, timeAgo } from "./git";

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
