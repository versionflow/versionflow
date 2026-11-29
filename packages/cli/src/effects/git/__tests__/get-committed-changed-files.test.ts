import { describe, expect, test } from 'vitest';

import { createTestRepo } from '../../../test-support/create-test-repo.js';
import { getCommittedChangedFiles } from '../get-committed-changed-files.js';

describe('getCommittedChangedFiles', () => {
  test('reports only what the branch added, not what the base advanced by', async () => {
    const repo = await createTestRepo();
    await repo.write('packages/base/index.js', 'base');
    await repo.commit('first');

    await repo.git('checkout', '-q', '-b', 'feat/x');
    await repo.write('packages/mine/index.js', 'mine');
    await repo.commit('mine');

    await repo.git('checkout', '-q', 'main');
    await repo.write('packages/theirs/index.js', 'theirs');
    await repo.commit('theirs');

    await repo.git('checkout', '-q', 'feat/x');

    const files = await getCommittedChangedFiles('main', repo.dir);

    expect(files).toEqual(['packages/mine/index.js']);
  });

  test('returns undefined for a base ref that does not resolve', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');

    expect(
      await getCommittedChangedFiles('nope/nope', repo.dir),
    ).toBeUndefined();
  });

  test('returns undefined, not an empty diff, when the base has no merge base with HEAD', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');

    // An orphan branch shares no history with main at all, so the three-dot
    // diff cannot compute a merge base and git errors rather than diffing.
    await repo.git('checkout', '-q', '--orphan', 'unrelated');
    await repo.git('rm', '-rf', '--cached', '.');
    await repo.write('b.txt', 'b');
    await repo.commit('second');

    expect(await getCommittedChangedFiles('main', repo.dir)).toBeUndefined();
  });
});
