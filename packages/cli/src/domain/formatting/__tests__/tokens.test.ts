import { describe, expect, test } from 'vitest';

import { supportsColor } from 'chalk';

import { tokens } from '../tokens.js';

// One sequence, in order: `tokens.disableColor()` is process-wide and cannot
// be undone, and this file gets its own module instance.
describe('the token instance', () => {
  test("styles at chalk's own level when nothing disables colour", () => {
    expect(supportsColor).toBeTruthy();
    expect(tokens.emphasis('x')).toBe('\u001b[1mx\u001b[22m');
  });

  test('disableColor turns every token off', () => {
    tokens.disableColor();

    expect(
      [
        tokens.emphasis('a'),
        tokens.muted('b'),
        tokens.danger('c'),
        tokens.success('d'),
        tokens.warning('e'),
        tokens.accent('f'),
        tokens.channel('g'),
      ].join(' '),
    ).toBe('a b c d e f g');
  });
});
