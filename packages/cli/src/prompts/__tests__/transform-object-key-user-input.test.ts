import { describe, expect, test } from 'vitest';

import { transformObjectKeyUserInput } from '../transform-object-key-user-input.js';

describe('transformObjectKeyUserInput', () => {
  test('turns spaces into hyphens instead of dropping them', () => {
    expect(transformObjectKeyUserInput('my preset')).toBe('my-preset');
  });

  test('turns any run of whitespace into one hyphen per character', () => {
    expect(transformObjectKeyUserInput('a \t\nb')).toBe('a---b');
  });

  test('preserves the case the user typed', () => {
    expect(transformObjectKeyUserInput('My Preset')).toBe('My-Preset');
  });

  test('keeps dots, which the prompt hint already promises are allowed', () => {
    expect(transformObjectKeyUserInput('v1.2.x')).toBe('v1.2.x');
  });

  test('keeps hyphens and underscores', () => {
    expect(transformObjectKeyUserInput('a-b_c')).toBe('a-b_c');
  });

  test('drops characters that cannot appear in a key', () => {
    expect(transformObjectKeyUserInput('@scope/pkg!')).toBe('scopepkg');
  });

  test('leaves an empty string empty', () => {
    expect(transformObjectKeyUserInput('')).toBe('');
  });
});
