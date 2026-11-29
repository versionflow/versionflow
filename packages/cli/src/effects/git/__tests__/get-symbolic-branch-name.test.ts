import { describe, expect, test } from 'vitest';

import { getSymbolicBranchName } from '../get-symbolic-branch-name.js';
import { createTestRepo } from '../../../test-support/create-test-repo.js';
import os from 'node:os';

describe('getSymbolicBranchName', () => {
  test('names the branch of a repository with no commits yet', async () => {
    const repo = await createTestRepo();

    expect(await getSymbolicBranchName(repo.dir)).toBe('main');
  });

  test('names the checked out branch', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');
    await repo.git('checkout', '-q', '-b', 'release/next');

    expect(await getSymbolicBranchName(repo.dir)).toBe('release/next');
  });

  test('is undefined in detached HEAD', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');
    await repo.git('checkout', '-q', '--detach');

    expect(await getSymbolicBranchName(repo.dir)).toBeUndefined();
  });

  test('is undefined outside a repository, rather than throwing', async () => {
    expect(await getSymbolicBranchName(os.tmpdir())).toBeUndefined();
  });
});
