import type { GitClient } from '../../shared/types/git-client.js';
import type { PublishResult } from './publish-result.js';

type Comparison = Pick<
  PublishResult,
  | 'messages'
  | 'releaseCommit'
  | 'cutCommit'
  | 'treesMatch'
  | 'pullRequestNumber'
>;

/**
 * Compares the files of the release commit and the merge commit of the release
 * pull request `findPullRequest` returns. It never rejects: what it cannot find
 * out stays `undefined`, with a warning when a call failed.
 */
export async function compareRelease(
  git: GitClient,
  findPullRequest: () => Promise<
    | { number: number; headSha: string; mergeCommitSha: string | undefined }
    | undefined
  >,
): Promise<Comparison> {
  const comparison: Comparison = {
    messages: [],
    releaseCommit: undefined,
    cutCommit: undefined,
    treesMatch: undefined,
    pullRequestNumber: undefined,
  };
  try {
    const pullRequest = await findPullRequest();
    if (pullRequest === undefined) return comparison;
    const { number, headSha, mergeCommitSha } = pullRequest;
    comparison.pullRequestNumber = number;
    comparison.releaseCommit = headSha;

    if (!(await git.fetchCommit(headSha))) return comparison;
    const parents = await git.getParents(headSha);
    if (parents.length === 1) comparison.cutCommit = parents[0];

    if (
      mergeCommitSha === undefined ||
      !(await git.fetchCommit(mergeCommitSha))
    ) {
      return comparison;
    }
    comparison.treesMatch =
      (await git.getTree(headSha)) === (await git.getTree(mergeCommitSha));
    if (!comparison.treesMatch) {
      comparison.messages.push(
        `Warning: the release commit and the merge commit of pull request #${String(number)} do not hold the same files.`,
      );
    }
  } catch (error) {
    comparison.messages.push(
      `Warning: could not compare the release commit with the merge commit: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return comparison;
}
