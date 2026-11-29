import { describe, expect, test } from 'vitest';

import { formatGitTagResults } from '../format-git-tag-results.js';
import { stripAnsi } from '../../../test-support/strip-ansi.js';

const HEAD = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);

const BASE = { flow: 'main', version: '1.0.0', commit: HEAD } as const;

describe('formatGitTagResults', () => {
  test('renders nothing without tags', () => {
    expect(formatGitTagResults([], { dryRun: false })).toBe('');
  });

  test('lists each outcome under one heading', () => {
    const output = stripAnsi(
      formatGitTagResults(
        [
          { ...BASE, name: 'a@1.0.0', package: 'a', outcome: 'created' },
          {
            ...BASE,
            name: 'b@1.0.0',
            package: 'b',
            outcome: 'alreadyExists',
            existingCommit: HEAD,
          },
          {
            ...BASE,
            name: 'c@1.0.0',
            package: 'c',
            outcome: 'conflict',
            existingCommit: OTHER,
          },
          {
            ...BASE,
            name: 'd@1.0.0',
            package: 'd',
            outcome: 'failed',
            error: 'boom',
          },
        ],
        { dryRun: false },
      ),
    );

    expect(output.split('\n')).toEqual([
      'Git tags',
      '  ✓ a@1.0.0  created',
      '  • b@1.0.0  already exists',
      '  ! c@1.0.0  exists on bbbbbbb, not on aaaaaaa. Left untouched.',
      '  ✗ d@1.0.0  boom',
    ]);
  });

  test('marks a dry run', () => {
    const output = stripAnsi(
      formatGitTagResults(
        [{ ...BASE, name: 'a@1.0.0', package: 'a', outcome: 'pending' }],
        { dryRun: true },
      ),
    );

    expect(output.split('\n')).toEqual([
      'Git tags (dry run, none created)',
      '  + a@1.0.0  would be created',
    ]);
  });
});
