import { describe, expect, test } from 'vitest';
import { toErrorMessage } from '../to-error-message.js';

describe('toErrorMessage', () => {
  test('returns the message of an Error', () => {
    expect(toErrorMessage(new Error('disk full'))).toBe('disk full');
  });

  test('turns any other thrown value into a string', () => {
    expect(toErrorMessage('boom')).toBe('boom');
    expect(toErrorMessage(42)).toBe('42');
    expect(toErrorMessage(undefined)).toBe('undefined');
  });
});
