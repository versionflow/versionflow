import type { CommitStatus } from '../shared/types/commit-status.js';
import type { GitHubClient } from '../shared/types/github-client.js';
import type { MergedPullRequest } from '../shared/types/merged-pull-request.js';
import type { PullRequest } from '../shared/types/pull-request.js';

/**
 * A GitHub client that keeps one open pull request in memory. `merged` is
 * newest first, `commitMessages` and `statuses` are keyed by sha, and `calls`
 * lists every call in order.
 */
export function createFakeGitHub(
  initial: {
    open?: PullRequest;
    merged?: MergedPullRequest[];
    commitMessages?: Record<string, string>;
  } = {},
): GitHubClient & {
  calls: { method: string; args: unknown[] }[];
  statuses: Record<string, CommitStatus>;
} {
  const { merged = [], commitMessages = {} } = initial;
  const calls: { method: string; args: unknown[] }[] = [];
  const statuses: Record<string, CommitStatus> = {};
  let open = initial.open;

  const record = (method: string, ...args: unknown[]) => {
    calls.push({ method, args });
    return Promise.resolve();
  };

  return {
    calls,
    statuses,
    async findOpenPullRequest(input) {
      await record('findOpenPullRequest', input);
      return open && { ...open };
    },
    async findNewestMergedPullRequest(input) {
      await record('findNewestMergedPullRequest', input);
      return merged.find(
        (pull) => pull.headRef === input.head && pull.baseRef === input.base,
      );
    },
    async findMergedPullRequestForCommit(sha) {
      await record('findMergedPullRequestForCommit', sha);
      return merged.find(
        (pull) => pull.headSha === sha || pull.mergeCommitSha === sha,
      );
    },
    async getCommitMessage(sha) {
      await record('getCommitMessage', sha);
      return commitMessages[sha];
    },
    async createPullRequest(input) {
      await record('createPullRequest', input);
      open = {
        number: 1,
        nodeId: 'PR_1',
        url: 'https://github.com/o/r/pull/1',
        draft: input.draft,
        headSha: '',
        title: input.title,
        body: input.body,
        labels: [],
      };
      return { ...open };
    },
    async updatePullRequest(number, input) {
      await record('updatePullRequest', number, input);
      if (open) open = { ...open, ...input };
    },
    async markReadyForReview(nodeId) {
      await record('markReadyForReview', nodeId);
      if (open) open = { ...open, draft: false };
    },
    async closePullRequest(number, comment) {
      await record('closePullRequest', number, comment);
      open = undefined;
    },
    async addLabels(number, labels) {
      await record('addLabels', number, labels);
      if (open) {
        open = { ...open, labels: [...new Set([...open.labels, ...labels])] };
      }
    },
    async setCommitStatus(sha, status) {
      await record('setCommitStatus', sha, status);
      statuses[sha] = status;
    },
  };
}
