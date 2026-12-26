import { Injectable } from "@nestjs/common";
import { GITHUB_API, MAX_COMMIT_PAGES } from "../constants/index.js";
import {
  CommitPage,
  GithubRepoDetails,
  GithubBranch,
  IncomingCommit,
} from "../types/index.js";
import {
  nextLink,
  parseApiCommit,
  readGithubError,
  readNumber,
  readObject,
  readRateLimitReset,
  readString,
} from "../utils/index.js";

@Injectable()
export class GithubClient {
  async getRepo(
    token: string,
    owner: string,
    name: string,
  ): Promise<GithubRepoDetails> {
    const body = await this.requestJson(
      token,
      `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`,
    );
    const id = readNumber(body, "id");
    const repoName = readString(body, "name");
    const login = readString(readObject(body, "owner"), "login");
    if (id === null || !repoName || !login) {
      throw new GithubRequestError(
        "GitHub returned an unexpected repository",
        502,
        null,
      );
    }

    return {
      id,
      owner: login,
      name: repoName,
      defaultBranch: readString(body, "default_branch"),
      url:
        readString(body, "html_url") ??
        `https://github.com/${login}/${repoName}`,
    };
  }

  async createWebhook(
    token: string,
    owner: string,
    name: string,
    payloadUrl: string,
    secret: string,
  ): Promise<number> {
    const body = await this.requestJson(
      token,
      `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/hooks`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "web",
          active: true,
          events: ["push"],
          config: {
            url: payloadUrl,
            content_type: "json",
            secret,
            insecure_ssl: "0",
          },
        }),
      },
    );
    const id = readNumber(body, "id");
    if (id === null) {
      throw new GithubRequestError(
        "GitHub did not return a webhook id",
        502,
        null,
      );
    }

    return id;
  }

  async deleteWebhook(
    token: string,
    owner: string,
    name: string,
    hookId: number,
  ): Promise<void> {
    try {
      await this.request(
        token,
        `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/hooks/${hookId}`,
        { method: "DELETE" },
      );
    } catch (error) {
      if (
        error instanceof GithubRequestError &&
        (error.status === 404 || error.isAuth)
      ) {
        return;
      }

      throw error;
    }
  }

  async listBranches(
    token: string,
    owner: string,
    name: string,
    etag?: string | null,
  ): Promise<{
    branches: GithubBranch[];
    etag: string | null;
    notModified: boolean;
  }> {
    const response = await this.request(
      token,
      `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/branches?per_page=100`,
      {
        headers: etag ? { "If-None-Match": etag } : undefined,
      },
    );
    if (response.status === 304) {
      return { branches: [], etag: null, notModified: true };
    }
    const body = (await response.json()) as unknown;
    if (!Array.isArray(body)) {
      return {
        branches: [],
        etag: response.headers.get("etag"),
        notModified: false,
      };
    }

    const branches = body.flatMap((item) => {
      const name = readString(item, "name");
      const sha = readString(readObject(item, "commit"), "sha");
      return name ? [{ name, sha }] : [];
    });
    return {
      branches,
      etag: response.headers.get("etag"),
      notModified: false,
    };
  }

  async listCommitsSince(
    token: string,
    owner: string,
    name: string,
    branch: string,
    since: Date,
    etag?: string,
  ): Promise<CommitPage> {
    const params = new URLSearchParams({
      sha: branch,
      since: since.toISOString(),
      per_page: "100",
    });
    let url: string | null =
      `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/commits?${params}`;
    const commits: IncomingCommit[] = [];
    let pages = 0;
    let responseEtag: string | null = null;

    while (url && pages < MAX_COMMIT_PAGES) {
      const response = await this.request(token, url, {
        headers: etag && pages === 0 ? { "If-None-Match": etag } : undefined,
      });
      if (response.status === 304) {
        return {
          commits: [],
          complete: true,
          etag: etag ?? null,
          notModified: true,
        };
      }
      if (pages === 0) {
        responseEtag = response.headers.get("etag");
      }
      const body: unknown = await response.json();
      if (Array.isArray(body)) {
        for (const item of body) {
          const commit = parseApiCommit(item);
          if (commit) {
            commits.push(commit);
          }
        }
      }
      pages += 1;
      url = nextLink(response.headers.get("link"));
    }

    return {
      commits,
      complete: url === null,
      etag: responseEtag,
      notModified: false,
    };
  }

  private async requestJson(
    token: string,
    url: string,
    init?: RequestInit,
  ): Promise<unknown> {
    const response = await this.request(token, url, init);
    return response.json() as Promise<unknown>;
  }

  private async request(
    token: string,
    url: string,
    init?: RequestInit,
  ): Promise<Response> {
    let response: Response;
    try {
      response = await fetch(url, {
        ...init,
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token}`,
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "huh",
          ...init?.headers,
        },
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "GitHub request failed";
      throw new GithubRequestError(message, 0, null);
    }

    if (response.ok || response.status === 304) {
      return response;
    }

    const rateLimitReset = readRateLimitReset(response);
    const detail = await readGithubError(response);
    throw new GithubRequestError(
      detail.message,
      response.status,
      rateLimitReset,
      detail.errors,
    );
  }
}

export class GithubRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly rateLimitReset: Date | null,
    readonly errors: unknown[] = [],
  ) {
    super(message);
    this.name = "GithubRequestError";
  }

  get isRateLimit(): boolean {
    return this.rateLimitReset !== null;
  }

  get isAuth(): boolean {
    return this.status === 401 || (this.status === 403 && !this.isRateLimit);
  }
}
