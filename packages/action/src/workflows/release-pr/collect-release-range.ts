import type { ReleasePrBodyInput } from '../../domain/pr-body/index.js';
import { parseCutTrailer } from '../../domain/release-commit/index.js';
import type { GitClient } from '../../shared/types/git-client.js';
import type { GitHubClient } from '../../shared/types/github-client.js';

const CHANGESET_FILE = /^\.versionflow\/[^/]+\/[^/]+\.md$/;

/**
 * Reads what the description says about the commits around the cut: those since
 * the cut of the newest merged release pull request, when that is known, and
 * those on the base branch after this cut.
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

  const previousCut = await findPreviousCut(input);
  if (previousCut === undefined || !(await git.fetchCommit(previousCut))) {
    return {
      compareUrl: undefined,
      commitsWithoutChangeset: undefined,
      behindCount,
    };
  }

  const commits = await git.listFirstParentCommits(previousCut, cut);
  return {
    compareUrl: `${context.serverUrl}/${context.repository}/compare/${previousCut}...${cut}`,
    commitsWithoutChangeset: commits
      .filter(
        ({ addedFiles }) =>
          !addedFiles.some((path) => CHANGESET_FILE.test(path)),
      )
      .map(({ sha, subject }) => ({ sha, subject })),
    behindCount,
  };
}

async function findPreviousCut(input: {
  github: GitHubClient;
  branch: string;
  baseBranch: string;
}): Promise<string | undefined> {
  const merged = await input.github.findNewestMergedPullRequest({
    head: input.branch,
    base: input.baseBranch,
  });
  if (merged === undefined) return undefined;
  const message = await input.github.getCommitMessage(merged.headSha);
  return message === undefined ? undefined : parseCutTrailer(message);
}
