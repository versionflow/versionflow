import { mkdtemp, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { normalizeCliResult } from '../../src/normalize-cli-result.js';

describe('normalizeCliResult', () => {
  it('replaces the real and the given fixture path with <repo>', async () => {
    const d = await mkdtemp(path.join(tmpdir(), 'vf-norm-'));
    const real = await realpath(d);

    const result = normalizeCliResult(
      { exitCode: 0, stdout: `${real}/x and ${d}/y`, stderr: '' },
      d,
    );

    expect(result.stdout).toBe('<repo>/x and <repo>/y');
  });

  it('replaces the generated package scope in both streams', () => {
    const result = normalizeCliResult(
      {
        exitCode: 1,
        stdout: '@vf-1a2b3c4d/ui',
        stderr: '@vf-1a2b3c4d/app@1.0.0',
      },
      tmpdir(),
    );

    expect(result.stderr).toBe('@vf-<scope>/app@1.0.0');
    expect(result.stdout).toBe('@vf-<scope>/ui');
  });

  it('keeps the exit code', () => {
    const result = normalizeCliResult(
      { exitCode: 7, stdout: '', stderr: '' },
      tmpdir(),
    );

    expect(result.exitCode).toBe(7);
  });

  it('throws when the output carries an ANSI escape', () => {
    expect(() =>
      normalizeCliResult(
        { exitCode: 0, stdout: '\u001b[31mred', stderr: '' },
        tmpdir(),
      ),
    ).toThrow(
      'ANSI escape in CLI output: characterization tests run without colour',
    );
  });
});
