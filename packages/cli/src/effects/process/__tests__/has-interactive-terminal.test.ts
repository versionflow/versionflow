import { afterEach, describe, expect, test } from 'vitest';

import { hasInteractiveTerminal } from '../has-interactive-terminal.js';
import { setTty } from '../../../test-support/set-tty.js';

const ORIGINAL_STDIN_IS_TTY = process.stdin.isTTY;
const ORIGINAL_STDOUT_IS_TTY = process.stdout.isTTY;

afterEach(() => {
  setTty(ORIGINAL_STDIN_IS_TTY, ORIGINAL_STDOUT_IS_TTY);
});

describe('hasInteractiveTerminal', () => {
  test.each([
    [true, true, true],
    [true, undefined, false],
    [undefined, true, false],
    [undefined, undefined, false],
  ])('stdin %s, stdout %s gives %s', (stdin, stdout, expected) => {
    setTty(stdin, stdout);

    expect(hasInteractiveTerminal()).toBe(expected);
  });
});
