import { describe, expect, it } from 'vitest';
import { buildReleaseCommitMessage } from '../build-release-commit-message.js';

describe('buildReleaseCommitMessage', () => {
  it('records the cut in a trailer below the subject', () => {
    expect(
      buildReleaseCommitMessage({
        subject: 'Release main',
        cut: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      }),
    ).toBe('Release main\n\nCut: aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n');
  });
});
