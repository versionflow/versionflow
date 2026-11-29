import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { canPrompt } from '../can-prompt.js';
import { setTty } from '../../../test-support/set-tty.js';

const ORIGINAL_STDIN_IS_TTY = process.stdin.isTTY;
const ORIGINAL_STDOUT_IS_TTY = process.stdout.isTTY;

beforeEach(() => {
  // The suite itself may run under CI; start every test from "not CI".
  vi.stubEnv('CI', undefined);
});

afterEach(() => {
  setTty(ORIGINAL_STDIN_IS_TTY, ORIGINAL_STDOUT_IS_TTY);
  vi.unstubAllEnvs();
});

describe('canPrompt', () => {
  test('is true when stdin and stdout are both terminals', () => {
    setTty(true, true);
    expect(canPrompt(true)).toBe(true);
  });

  test('is false when stdin is not a terminal', () => {
    setTty(undefined, true);
    expect(canPrompt(true)).toBe(false);
  });

  test('is false when stdout is not a terminal', () => {
    setTty(true, undefined);
    expect(canPrompt(true)).toBe(false);
  });

  test('is false in a terminal when --no-interactive was passed', () => {
    setTty(true, true);
    expect(canPrompt(false)).toBe(false);
  });

  test('is false in a terminal when CI is set', () => {
    setTty(true, true);
    vi.stubEnv('CI', '1');
    expect(canPrompt(true)).toBe(false);
  });

  test('is true in a terminal when CI is "false"', () => {
    setTty(true, true);
    vi.stubEnv('CI', 'false');
    expect(canPrompt(true)).toBe(true);
  });
});
