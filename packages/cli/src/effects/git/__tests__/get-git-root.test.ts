import { describe, expect, test } from 'vitest';

import { realpath } from 'node:fs/promises';
import os from 'node:os';
import { createTestRepo } from '../../../test-support/create-test-repo.js';
import { getGitRoot } from '../get-git-root.js';

describe('getGitRoot', () => {
  test('returns the repository root', async () => {
    const repo = await createTestRepo();
    await repo.write('packages/a/index.js', 'a');
    await repo.commit('first');

    const root = await getGitRoot(repo.dir);

    // macOS temp dirs are symlinked, so resolve both sides before comparing —
    // a suffix check would also pass for an unrelated directory of the same
    // basename.
    expect(root).toBeDefined();
    expect(root).toBe(await realpath(repo.dir));
  });

  test('is undefined outside one, rather than throwing', async () => {
    expect(await getGitRoot(os.tmpdir())).toBeUndefined();
  });
});
