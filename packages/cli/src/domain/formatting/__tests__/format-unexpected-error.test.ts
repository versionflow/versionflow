import { describe, expect, test } from 'vitest';

import { formatUnexpectedError } from '../format-unexpected-error.js';

describe('formatUnexpectedError', () => {
  test.each([
    [new Error('boom'), 'Unexpected error: boom'],
    [new Error(''), 'Unexpected error: Error'],
    [new TypeError('x'), 'Unexpected error: x'],
    ['text', 'Unexpected error: text'],
    [42, 'Unexpected error: 42'],
    [undefined, 'Unexpected error: undefined'],
  ])('formats %s', (error, expected) => {
    expect(formatUnexpectedError(error)).toBe(expected);
  });
});
