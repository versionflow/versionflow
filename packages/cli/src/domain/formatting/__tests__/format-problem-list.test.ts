import { describe, expect, test } from 'vitest';

import { formatProblemList } from '../format-problem-list.js';

import { stripAnsi } from '../../../test-support/strip-ansi.js';

describe('formatProblemList', () => {
  test('numbers each problem and indents it one level', () => {
    const output = stripAnsi(formatProblemList(['first bad', 'second bad']));

    expect(output.split('\n')).toEqual(['  1. first bad', '  2. second bad']);
  });
});
