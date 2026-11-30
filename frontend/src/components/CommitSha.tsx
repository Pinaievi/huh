import type { Repository } from "../api/github";
import { commitUrl, shortSha } from "../lib/git";

interface CommitShaProps {
  sha: string;
  /** Missing while the repositories are loading; the sha is then plain text. */
  repository: Repository | undefined;
  className?: string;
}

/** The short sha of a commit, leading to that commit on GitHub. */
export function CommitSha({ sha, repository, className = "" }: CommitShaProps) {
  const classes = `mono ${className}`.trim();
  if (!repository) return <span className={classes}>{shortSha(sha)}</span>;
  return (
    <a
      className={`${classes} commit-link`}
      href={commitUrl(repository, sha)}
      target="_blank"
      rel="noopener noreferrer"
      title="Open this commit on GitHub"
    >
      {shortSha(sha)}
    </a>
  );
}
