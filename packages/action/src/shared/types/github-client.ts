import type { MergedPullRequest } from './merged-pull-request.js';
import type { PullRequest } from './pull-request.js';
import type { CommitStatus } from './commit-status.js';

/**
 * Operations on one GitHub repository; `head` is a branch of that repository. A
 * call the API refuses rejects with its status and message.
 */
export type GitHubClient = {
  findOpenPullRequest(input: {
    head: string;
    base: string;
  }): Promise<PullRequest | undefined>;
  /** Among the 30 most recently updated closed pull requests, the one merged last. */
  findNewestMergedPullRequest(input: {
    head: string;
    base: string;
  }): Promise<MergedPullRequest | undefined>;
  /** The merged pull request whose head or merge commit is `sha`. Tries three times, two seconds apart. */
  findMergedPullRequestForCommit(
    sha: string,
  ): Promise<MergedPullRequest | undefined>;
  /** `undefined` when the repository has no such commit. */
  getCommitMessage(sha: string): Promise<string | undefined>;
  createPullRequest(input: {
    head: string;
    base: string;
    title: string;
    body: string;
    draft: boolean;
  }): Promise<PullRequest>;
  updatePullRequest(
    number: number,
    input: { title: string; body: string },
  ): Promise<void>;
  markReadyForReview(nodeId: string): Promise<void>;
  closePullRequest(number: number, comment: string): Promise<void>;
  addLabels(number: number, labels: string[]): Promise<void>;
  /** A description longer than 140 characters is cut. */
  setCommitStatus(sha: string, status: CommitStatus): Promise<void>;
};
