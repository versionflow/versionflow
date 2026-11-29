import { describe, expect, test } from 'vitest';

import { getRemoteDefaultBranch } from '../get-remote-default-branch.js';
import { createTestRepo } from '../../../test-support/create-test-repo.js';
import os from 'node:os';

describe('getRemoteDefaultBranch', () => {
  test("names the branch origin's HEAD points at", async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');
    await repo.git('update-ref', 'refs/remotes/origin/trunk', 'HEAD');
    await repo.git(
      'symbolic-ref',
      'refs/remotes/origin/HEAD',
      'refs/remotes/origin/trunk',
    );

    expect(await getRemoteDefaultBranch(repo.dir)).toBe('trunk');
  });

  test('is undefined without an origin HEAD', async () => {
    const repo = await createTestRepo();

    expect(await getRemoteDefaultBranch(repo.dir)).toBeUndefined();
  });

  test('is undefined outside a repository, rather than throwing', async () => {
    expect(await getRemoteDefaultBranch(os.tmpdir())).toBeUndefined();
  });
});
