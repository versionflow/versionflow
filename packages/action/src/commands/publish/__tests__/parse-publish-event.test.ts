import { describe, expect, it } from 'vitest';
import { parsePublishEvent } from '../parse-publish-event.js';

const PAYLOAD = {
  action: 'closed',
  pull_request: {
    merged: true,
    number: 7,
    merge_commit_sha: 'squash',
    head: {
      ref: 'versionflow-release/main',
      sha: 'release',
      repo: { full_name: 'o/r' },
    },
    base: { ref: 'main', repo: { full_name: 'o/r' } },
  },
};

describe('parsePublishEvent', () => {
  it.each(['push', 'workflow_dispatch'])('needs no payload for %s', (name) => {
    expect(parsePublishEvent(name, undefined)).toEqual({
      ok: true,
      value: { name },
    });
  });

  it('names an event it does not know', () => {
    expect(parsePublishEvent('pull_request', PAYLOAD)).toEqual({
      ok: true,
      value: { name: 'other', eventName: 'pull_request' },
    });
  });

  it('reads the pull request', () => {
    expect(parsePublishEvent('pull_request_target', PAYLOAD)).toEqual({
      ok: true,
      value: {
        name: 'pull_request_target',
        action: 'closed',
        merged: true,
        number: 7,
        headRef: 'versionflow-release/main',
        headSha: 'release',
        baseRef: 'main',
        mergeCommitSha: 'squash',
        sameRepository: true,
      },
    });
  });

  it.each([{ full_name: 'fork/r' }, null])(
    'tells a head in another or a deleted repository: %o',
    (repo) => {
      const { pull_request: pull } = PAYLOAD;

      expect(
        parsePublishEvent('pull_request_target', {
          ...PAYLOAD,
          pull_request: {
            ...pull,
            merge_commit_sha: null,
            head: { ...pull.head, repo },
          },
        }),
      ).toMatchObject({
        ok: true,
        value: { sameRepository: false, mergeCommitSha: undefined },
      });
    },
  );

  it('reports a payload without a pull request', () => {
    expect(
      parsePublishEvent('pull_request_target', { action: 'closed' }),
    ).toEqual({
      ok: false,
      problems: [expect.stringContaining('pull_request: ')],
    });
  });
});
