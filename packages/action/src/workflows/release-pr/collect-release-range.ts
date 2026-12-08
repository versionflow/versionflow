import type { ReleasePrBodyInput } from '../../domain/pr-body/index.js';
import { parseCutTrailer } from '../../domain/release-commit/index.js';
import type { GitClient } from '../../shared/types/git-client.js';
import type { GitHubClient } from '../../shared/types/github-client.js';

const CHANGESET_FILE = /^\.versionflow\/[^/]+\/[^/]+\.md$/;

/**
 * Reads what the description says about the commits around the cut: those since
 * the cut of the newest merged release pull request, when that is known, and
 * those on the base branch after this cut. The merge commit of that pull request
 * does not count as a commit without a changeset.
 */
export async function collectReleaseRange(input: {
  git: GitClient;
  github: GitHubClient;
  context: { repository: string; serverUrl: string };
  branch: string;
  baseBranch: string;
  cut: string;
  tip: string;
}): Promise<
  Pick<
    ReleasePrBodyInput,
    'compareUrl' | 'commitsWithoutChangeset' | 'behindCount'
  >
> {
  const { git, context, cut } = input;
  const behindCount = (await git.listFirstParentCommits(cut, input.tip)).length;

  const previous = await findPreviousRelease(input);
  if (previous === undefined || !(await git.fetchCommit(previous.cut))) {
    return {
      compareUrl: undefined,
      commitsWithoutChangeset: undefined,
      behindCount,
    };
  }

  const commits = await git.listFirstParentCommits(previous.cut, cut);
  return {
    compareUrl: `${context.serverUrl}/${context.repository}/compare/${previous.cut}...${cut}`,
    commitsWithoutChangeset: commits
      .filter(
        ({ sha, addedFiles }) =>
          sha !== previous.mergeCommitSha &&
          !addedFiles.some((path) => CHANGESET_FILE.test(path)),
      )
      .map(({ sha, subject }) => ({ sha, subject })),
    behindCount,
  };
}

async function findPreviousRelease(input: {
  github: GitHubClient;
  branch: string;
  baseBranch: string;
}): Promise<{ cut: string; mergeCommitSha: string } | undefined> {
  const merged = await input.github.findNewestMergedPullRequest({
    head: input.branch,
    base: input.baseBranch,
  });
  if (merged === undefined) return undefined;
  const message = await input.github.getCommitMessage(merged.headSha);
  const cut = message === undefined ? undefined : parseCutTrailer(message);
  return cut === undefined
    ? undefined
    : { cut, mergeCommitSha: merged.mergeCommitSha };
}
