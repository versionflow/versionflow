import type { Repo } from '@versionflow/test-fixtures/repo';
import { runGit } from '@versionflow/test-fixtures/fixture';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { onTestFinished } from 'vitest';

/**
 * Creates a bare repository, adds it to `repo` as `origin` and pushes `branch`
 * (`main` by default).
 * Returns its directory, which is removed when the current test finishes.
 */
export async function addBareOrigin(
  repo: Repo,
  branch = 'main',
): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'vf-e2e-origin-'));
  onTestFinished(() => rm(dir, { recursive: true, force: true }));
  await runGit(dir, ['init', '--bare', '-q', '-b', branch]);
  await repo.git(['remote', 'add', 'origin', dir]);
  await repo.git(['push', '-q', 'origin', branch]);
  return dir;
}
