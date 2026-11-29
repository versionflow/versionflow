import { mkdtemp, rm } from 'node:fs/promises';

import { onTestFinished } from 'vitest';
import os from 'node:os';
import path from 'node:path';

/** A new empty directory, removed when the current test finishes. */
export async function createTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'vf-test-'));

  onTestFinished(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  return dir;
}
