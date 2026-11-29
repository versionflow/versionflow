import { mkdtemp, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { normalizeColouredCliResult } from '../../src/normalize-coloured-cli-result.js';

describe('normalizeColouredCliResult', () => {
  it('makes every escape visible as <ESC> in both streams', () => {
    const result = normalizeColouredCliResult(
      {
        exitCode: 1,
        stdout: '\u001b[1mx\u001b[22m',
        stderr: '\u001b[31merror\u001b[39m',
      },
      tmpdir(),
    );

    expect(result).toEqual({
      exitCode: 1,
      stdout: '<ESC>[1mx<ESC>[22m',
      stderr: '<ESC>[31merror<ESC>[39m',
    });
  });

  it('still replaces the fixture path and the generated scope', async () => {
    const d = await mkdtemp(path.join(tmpdir(), 'vf-norm-'));
    const real = await realpath(d);

    const result = normalizeColouredCliResult(
      {
        exitCode: 0,
        stdout: `\u001b[36m${real}/x\u001b[39m and ${d}/y`,
        stderr: '\u001b[1m@vf-1a2b3c4d/app\u001b[22m',
      },
      d,
    );

    expect(result.stdout).toBe('<ESC>[36m<repo>/x<ESC>[39m and <repo>/y');
    expect(result.stderr).toBe('<ESC>[1m@vf-<scope>/app<ESC>[22m');
  });
});
