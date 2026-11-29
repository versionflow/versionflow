import { describe, expect, it, onTestFinished } from 'vitest';

import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { runCli } from '../src/run-cli.js';

async function mkTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'vf-e2e-smoke-'));
  onTestFinished(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

describe('runCli', () => {
  it('runs the built CLI and reports its version', async () => {
    const cwd = await mkTempDir();

    const result = await runCli(['--version'], { cwd });

    expect(result.exitCode).toBe(0);
    expect(result.stdout.trim()).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('reports a non-zero exit code without throwing', async () => {
    const cwd = await mkTempDir();

    const result = await runCli(['version'], { cwd });

    expect(result.exitCode).not.toBe(0);
  });
});
