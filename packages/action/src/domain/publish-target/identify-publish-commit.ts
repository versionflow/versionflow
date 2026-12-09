import type { PublishEvent } from '../../shared/types/publish-event.js';

type PullRequestEvent = Extract<PublishEvent, { name: 'pull_request_target' }>;

/**
 * The commit a run publishes, which is always the checked-out `head`, or every
 * reason why the event does not allow that. A manual run names no pull request,
 * so for `release-commit` the caller checks the one it looks up.
 */
export function identifyPublishCommit(input: {
  event: PublishEvent;
  publishFrom: 'merge-commit' | 'release-commit';
  head: string;
  branch: string;
  baseBranch: string;
}):
  | { ok: true; commit: string; pullRequestNumber: number | undefined }
  | { ok: false; reasons: string[] } {
  const { event, publishFrom, head } = input;
  switch (event.name) {
    case 'other':
      return {
        ok: false,
        reasons: [
          `The ${event.eventName} event is not supported. Use push, pull_request_target or a manual run.`,
        ],
      };
    case 'push':
      return publishFrom === 'merge-commit'
        ? { ok: true, commit: head, pullRequestNumber: undefined }
        : {
            ok: false,
            reasons: [
              '`publish-from: release-commit` needs the `pull_request_target` trigger or a manual run.',
            ],
          };
    case 'workflow_dispatch':
      return { ok: true, commit: head, pullRequestNumber: undefined };
    case 'pull_request_target': {
      if (event.action !== 'closed') {
        return {
          ok: false,
          reasons: [
            `Only the closed event of pull request #${String(event.number)} can publish.`,
          ],
        };
      }
      const reasons =
        publishFrom === 'merge-commit'
          ? findMergeCommitProblems(event, head)
          : findReleaseCommitProblems(event, input);
      return reasons.length > 0
        ? { ok: false, reasons }
        : { ok: true, commit: head, pullRequestNumber: event.number };
    }
  }
}

function findMergeCommitProblems(
  event: PullRequestEvent,
  head: string,
): string[] {
  const number = `#${String(event.number)}`;
  return [
    ...(event.merged ? [] : [`Pull request ${number} was not merged.`]),
    ...(event.mergeCommitSha === head
      ? []
      : [
          `The checked-out commit is not the merge commit of pull request ${number}.`,
        ]),
  ];
}

function findReleaseCommitProblems(
  event: PullRequestEvent,
  expected: { head: string; branch: string; baseBranch: string },
): string[] {
  const number = `#${String(event.number)}`;
  return [
    ...(event.merged ? [] : [`Pull request ${number} was not merged.`]),
    ...(event.headRef === expected.branch
      ? []
      : [`Pull request ${number} does not come from ${expected.branch}.`]),
    ...(event.sameRepository
      ? []
      : [`Pull request ${number} comes from another repository.`]),
    ...(event.baseRef === expected.baseBranch
      ? []
      : [`Pull request ${number} does not target ${expected.baseBranch}.`]),
    ...(event.headSha === expected.head
      ? []
      : [`The checked-out commit is not the head of pull request ${number}.`]),
  ];
}
