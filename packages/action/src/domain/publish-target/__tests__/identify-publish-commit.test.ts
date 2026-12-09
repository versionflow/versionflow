import { describe, expect, it } from 'vitest';
import { identifyPublishCommit } from '../identify-publish-commit.js';

const HEAD = 'h'.repeat(40);
const OTHER = 'o'.repeat(40);

const BRANCHES = {
  head: HEAD,
  branch: 'versionflow-release/main',
  baseBranch: 'main',
};

const MERGED = {
  name: 'pull_request_target',
  action: 'closed',
  merged: true,
  number: 7,
  headRef: 'versionflow-release/main',
  headSha: OTHER,
  baseRef: 'main',
  mergeCommitSha: OTHER,
  sameRepository: true,
} as const;

describe('identifyPublishCommit', () => {
  it.each([
    { publishFrom: 'merge-commit', name: 'push' },
    { publishFrom: 'merge-commit', name: 'workflow_dispatch' },
    { publishFrom: 'release-commit', name: 'workflow_dispatch' },
  ] as const)(
    'takes the checked-out commit for $publishFrom on $name',
    ({ publishFrom, name }) => {
      expect(
        identifyPublishCommit({ ...BRANCHES, publishFrom, event: { name } }),
      ).toEqual({ ok: true, commit: HEAD, pullRequestNumber: undefined });
    },
  );

  it.each([
    { publishFrom: 'merge-commit', shas: { mergeCommitSha: HEAD } },
    { publishFrom: 'release-commit', shas: { headSha: HEAD } },
  ] as const)(
    'takes the commit of the merged pull request for $publishFrom',
    ({ publishFrom, shas }) => {
      expect(
        identifyPublishCommit({
          ...BRANCHES,
          publishFrom,
          event: { ...MERGED, ...shas },
        }),
      ).toEqual({ ok: true, commit: HEAD, pullRequestNumber: 7 });
    },
  );

  it.each(['merge-commit', 'release-commit'] as const)(
    'refuses an event of pull request #7 other than closed for %s',
    (publishFrom) => {
      expect(
        identifyPublishCommit({
          ...BRANCHES,
          publishFrom,
          event: {
            ...MERGED,
            action: 'edited',
            headSha: HEAD,
            mergeCommitSha: HEAD,
          },
        }),
      ).toEqual({
        ok: false,
        reasons: ['Only the closed event of pull request #7 can publish.'],
      });
    },
  );

  it.each([
    {
      change: { mergeCommitSha: OTHER },
      reason:
        'The checked-out commit is not the merge commit of pull request #7.',
    },
    {
      // GitHub gives an unmerged pull request the sha of a test merge.
      change: { mergeCommitSha: HEAD, merged: false },
      reason: 'Pull request #7 was not merged.',
    },
  ])('refuses a merge commit: $reason', ({ change, reason }) => {
    expect(
      identifyPublishCommit({
        ...BRANCHES,
        publishFrom: 'merge-commit',
        event: { ...MERGED, ...change },
      }),
    ).toEqual({ ok: false, reasons: [reason] });
  });

  it.each([
    { change: { merged: false }, reason: 'Pull request #7 was not merged.' },
    {
      change: { headRef: 'feature' },
      reason: 'Pull request #7 does not come from versionflow-release/main.',
    },
    {
      change: { sameRepository: false },
      reason: 'Pull request #7 comes from another repository.',
    },
    {
      change: { baseRef: 'next' },
      reason: 'Pull request #7 does not target main.',
    },
    {
      change: { headSha: OTHER },
      reason: 'The checked-out commit is not the head of pull request #7.',
    },
  ])('refuses a release commit: $reason', ({ change, reason }) => {
    expect(
      identifyPublishCommit({
        ...BRANCHES,
        publishFrom: 'release-commit',
        event: { ...MERGED, headSha: HEAD, ...change },
      }),
    ).toEqual({ ok: false, reasons: [reason] });
  });

  it('reports every reason to refuse a release commit', () => {
    expect(
      identifyPublishCommit({
        ...BRANCHES,
        publishFrom: 'release-commit',
        event: {
          ...MERGED,
          merged: false,
          headRef: 'feature',
          sameRepository: false,
          baseRef: 'next',
        },
      }),
    ).toEqual({
      ok: false,
      reasons: [
        'Pull request #7 was not merged.',
        'Pull request #7 does not come from versionflow-release/main.',
        'Pull request #7 comes from another repository.',
        'Pull request #7 does not target main.',
        'The checked-out commit is not the head of pull request #7.',
      ],
    });
  });

  it('refuses a release commit on push', () => {
    expect(
      identifyPublishCommit({
        ...BRANCHES,
        publishFrom: 'release-commit',
        event: { name: 'push' },
      }),
    ).toEqual({
      ok: false,
      reasons: [
        '`publish-from: release-commit` needs the `pull_request_target` trigger or a manual run.',
      ],
    });
  });

  it.each(['merge-commit', 'release-commit'] as const)(
    'refuses an unsupported event for %s',
    (publishFrom) => {
      expect(
        identifyPublishCommit({
          ...BRANCHES,
          publishFrom,
          event: { name: 'other', eventName: 'pull_request' },
        }),
      ).toEqual({
        ok: false,
        reasons: [
          'The pull_request event is not supported. Use push, pull_request_target or a manual run.',
        ],
      });
    },
  );
});
