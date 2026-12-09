import { updateBehindCount } from '../../domain/pr-body/index.js';
import type { GitClient } from '../../shared/types/git-client.js';
import type { GitHubClient } from '../../shared/types/github-client.js';
import type { PullRequest } from '../../shared/types/pull-request.js';
import { refreshStatus } from './refresh-status.js';
import type { ReleasePrResult } from './release-pr-result.js';

/**
 * Sets the status of an open release pull request that is not rebuilt and
 * rewrites the behind count in its description when that changed. Returns the
 * parts of the result it decides.
 */
export async function refreshFrozenPullRequest(input: {
  git: GitClient;
  github: GitHubClient;
  open: PullRequest;
  baseBranch: string;
  tip: string;
}): Promise<Partial<ReleasePrResult>> {
  const { git, github, open, baseBranch, tip } = input;
  const { headSha } = open;
  if (!(await git.fetchCommit(headSha))) {
    return {
      failed: true,
      messages: [
        `The head of the release pull request #${String(open.number)} could not be fetched.`,
      ],
    };
  }

  const { status, cut } = await refreshStatus({
    git,
    github,
    baseBranch,
    headSha,
    tip,
  });
  if (cut !== undefined) {
    const behindCount = (await git.listFirstParentCommits(cut, tip)).length;
    const body = updateBehindCount(open.body, { behindCount, baseBranch });
    if (body !== open.body) {
      await github.updatePullRequest(open.number, { title: open.title, body });
    }
  }
  return {
    state: 'frozen',
    messages: [
      `The release pull request #${String(open.number)} is ready for review, so it was not rebuilt.`,
      status.description,
    ],
    headSha,
    cutSha: cut,
  };
}
