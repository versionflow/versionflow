import { mkdtemp, rm } from 'node:fs/promises';
import { onTestFinished } from 'vitest';
import os from 'node:os';
import path from 'node:path';

/**
 * Create a temp directory for the current test and remove it when the test
 * finishes. Set VF_E2E_KEEP=1 to leave it on disk for inspection after a
 * failure.
 */
export async function createTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'vf-e2e-'));

  onTestFinished(async () => {
    if (process.env['VF_E2E_KEEP'] === '1') {
      console.log(`kept fixture: ${dir}`);
      return;
    }

    await rm(dir, { recursive: true, force: true });
  });

  return dir;
}
