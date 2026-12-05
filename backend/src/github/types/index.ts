export interface IncomingCommit {
  sha: string;
  message: string | null;
  authorName: string | null;
  authorEmail: string | null;
  committedAt: Date | null;
}

export interface GithubRepoDetails {
  id: number;
  owner: string;
  name: string;
  defaultBranch: string | null;
  url: string;
}

export interface CommitPage {
  commits: IncomingCommit[];
  complete: boolean;
  etag: string | null;
  notModified: boolean;
}

export interface GithubBranch {
  name: string;
  sha: string | null;
}
