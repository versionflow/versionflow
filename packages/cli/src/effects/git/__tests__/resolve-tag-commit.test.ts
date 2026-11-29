import { describe, expect, test } from 'vitest';

import { createTestRepo } from '../../../test-support/create-test-repo.js';
import { resolveTagCommit } from '../resolve-tag-commit.js';

describe('resolveTagCommit', () => {
  test('returns undefined for a tag that does not exist', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');

    expect(await resolveTagCommit('@scope/a@1.0.0', repo.dir)).toBeUndefined();
  });

  test('returns the commit of a lightweight tag', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');
    const head = await repo.git('rev-parse', 'HEAD');
    await repo.git('tag', '@scope/a@1.0.0');

    expect(await resolveTagCommit('@scope/a@1.0.0', repo.dir)).toBe(head);
  });

  test('peels an annotated tag to its commit', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');
    const head = await repo.git('rev-parse', 'HEAD');
    await repo.git('tag', '-a', '-m', 'release', 'a@1.0.0');

    expect(await repo.git('cat-file', '-t', 'a@1.0.0')).toBe('tag');
    expect(await resolveTagCommit('a@1.0.0', repo.dir)).toBe(head);
  });

  test('ignores a branch of the same name', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');
    await repo.git('branch', 'a@1.0.0');

    expect(await resolveTagCommit('a@1.0.0', repo.dir)).toBeUndefined();
  });
});
