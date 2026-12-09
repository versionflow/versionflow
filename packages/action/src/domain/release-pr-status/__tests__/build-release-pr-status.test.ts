import { describe, expect, it } from 'vitest';
import { buildReleasePrStatus } from '../build-release-pr-status.js';

const CUT = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

describe('buildReleasePrStatus', () => {
  it('succeeds for a current release branch', () => {
    expect(
      buildReleasePrStatus({
        branch: { ok: true, cut: CUT },
        staleReasons: [],
      }),
    ).toEqual({
      state: 'success',
      context: 'versionflow/release-pr',
      description: 'Current. Cut at aaaaaaa.',
    });
  });

  it('fails with the first stale reason', () => {
    expect(
      buildReleasePrStatus({
        branch: { ok: true, cut: CUT },
        staleReasons: ['First reason.', 'Second reason.'],
      }),
    ).toEqual({
      state: 'failure',
      context: 'versionflow/release-pr',
      description: 'First reason.',
    });
  });

  it('fails with the branch reason ahead of any stale reason', () => {
    expect(
      buildReleasePrStatus({
        branch: { ok: false, reason: 'The release commit has no Cut trailer.' },
        staleReasons: ['First reason.'],
      }),
    ).toEqual({
      state: 'failure',
      context: 'versionflow/release-pr',
      description: 'The release commit has no Cut trailer.',
    });
  });
});
