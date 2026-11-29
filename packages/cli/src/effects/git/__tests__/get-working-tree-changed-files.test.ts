import { describe, expect, test } from 'vitest';

import { createTestRepo } from '../../../test-support/create-test-repo.js';
import { getWorkingTreeChangedFiles } from '../get-working-tree-changed-files.js';

describe('getWorkingTreeChangedFiles', () => {
  test('reports staged, unstaged and untracked paths', async () => {
    const repo = await createTestRepo();
    await repo.write('packages/a/index.js', 'a');
    await repo.write('packages/b/index.js', 'b');
    await repo.commit('first');

    await repo.write('packages/a/index.js', 'a changed');
    await repo.git('add', 'packages/a/index.js');
    await repo.write('packages/b/index.js', 'b changed');
    await repo.write('packages/c/index.js', 'c new');

    const files = await getWorkingTreeChangedFiles(repo.dir);

    expect(files).toContain('packages/a/index.js');
    expect(files).toContain('packages/b/index.js');
    // An entirely untracked directory collapses to the directory itself.
    expect(files.some((file) => file.startsWith('packages/c'))).toBe(true);
  });

  test('reports both sides of a rename', async () => {
    const repo = await createTestRepo();
    await repo.write('packages/from/index.js', 'shared');
    await repo.commit('first');

    await repo.git('mv', 'packages/from', 'packages/to');

    const files = await getWorkingTreeChangedFiles(repo.dir);

    expect(files).toContain('packages/to/index.js');
    expect(files).toContain('packages/from/index.js');
  });

  test('returns an empty list in a clean repository', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');

    expect(await getWorkingTreeChangedFiles(repo.dir)).toEqual([]);
  });
});
