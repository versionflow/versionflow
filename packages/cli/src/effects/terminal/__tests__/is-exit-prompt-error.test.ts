import { describe, expect, test } from 'vitest';

import { isExitPromptError } from '../is-exit-prompt-error.js';

describe('isExitPromptError', () => {
  test('is true for an Error named ExitPromptError', () => {
    const error = new Error('User force closed the prompt with SIGINT');
    error.name = 'ExitPromptError';

    expect(isExitPromptError(error)).toBe(true);
  });

  test('is false for any other Error', () => {
    expect(isExitPromptError(new Error('x'))).toBe(false);
  });

  test('is false for a non-Error value', () => {
    expect(isExitPromptError('ExitPromptError')).toBe(false);
  });
});
