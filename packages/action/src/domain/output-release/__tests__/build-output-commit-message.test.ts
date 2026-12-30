import { describe, expect, it } from 'vitest';
import { buildOutputCommitMessage } from '../build-output-commit-message.js';

describe('buildOutputCommitMessage', () => {
  it('writes the tag name, then a link to the source commit', () => {
    expect(
      buildOutputCommitMessage({
        version: '1.2.0',
        sourceUrl: 'https://github.com/versionflow/versionflow/commit/abc',
      }),
    ).toBe(
      'v1.2.0\n\nSource: https://github.com/versionflow/versionflow/commit/abc\n',
    );
  });
});
