import { describe, expect, test } from 'vitest';

import { formatOptionProblems } from '../format-option-problems.js';
import { stripAnsi } from '../../../test-support/strip-ansi.js';

describe('formatOptionProblems', () => {
  test('heads the numbered problems with their count', () => {
    const output = stripAnsi(formatOptionProblems(['first bad', 'second bad']));

    expect(output).toBe(
      [
        'error  Encountered 2 problem(s) with the command options:',
        '  1. first bad',
        '  2. second bad',
        '',
      ].join('\n'),
    );
  });
});
