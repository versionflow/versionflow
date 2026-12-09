import { describeReleaseBranch } from '../../domain/release-commit/index.js';
import { buildReleasePrStatus } from '../../domain/release-pr-status/index.js';
import { findStaleReasons } from '../../domain/staleness/index.js';
import type { CommitStatus } from '../../shared/types/commit-status.js';
import type { GitClient } from '../../shared/types/git-client.js';
import type { GitHubClient } from '../../shared/types/github-client.js';
import { collectStalenessInput } from './collect-staleness-input.js';

/**
 * Checks the head of the release pull request against the tip of the base
 * branch and sets its commit status. `cut` is `undefined` when the head is not
 * a release commit on the base branch.
 */
export async function refreshStatus(input: {
  git: GitClient;
  github: GitHubClient;
  baseBranch: string;
  headSha: string;
  tip: string;
}): Promise<{ status: CommitStatus; cut: string | undefined }> {
  const { git, github, baseBranch, headSha, tip } = input;
  const parents = await git.getParents(headSha);
  const [parent] = parents;
  const branch = describeReleaseBranch({
    parents,
    parentOnBase:
      parent !== undefined && (await git.isOnFirstParentHistory(parent, tip)),
    message: await git.getMessage(headSha),
    baseBranch,
  });
  const staleReasons = branch.ok
    ? findStaleReasons(
        await collectStalenessInput(git, {
          cut: branch.cut,
          releaseCommit: headSha,
          tip,
        }),
      )
    : [];
  const status = buildReleasePrStatus({ branch, staleReasons });
  await github.setCommitStatus(headSha, status);
  return { status, cut: branch.ok ? branch.cut : undefined };
}
