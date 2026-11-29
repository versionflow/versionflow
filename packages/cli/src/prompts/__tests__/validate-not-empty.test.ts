import { describe, expect, test } from 'vitest';
import { validateNotEmpty } from '../validate-not-empty.js';

describe('validateNotEmpty', () => {
  test('accepts an answer with text', () => {
    expect(validateNotEmpty(' fix ')).toBe(true);
  });

  test('rejects an empty or whitespace-only answer', () => {
    expect(validateNotEmpty('')).toBe('Must not be empty');
    expect(validateNotEmpty(' \t\n')).toBe('Must not be empty');
  });
});
