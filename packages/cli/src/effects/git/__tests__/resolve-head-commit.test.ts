import { describe, expect, test } from 'vitest';

import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createTestRepo } from '../../../test-support/create-test-repo.js';
import { resolveHeadCommit } from '../resolve-head-commit.js';

describe('resolveHeadCommit', () => {
  test('returns the full SHA of HEAD', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');

    expect(await resolveHeadCommit(repo.dir)).toBe(
      await repo.git('rev-parse', 'HEAD'),
    );
  });

  test('works in a detached HEAD', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');
    const head = await repo.git('rev-parse', 'HEAD');
    await repo.git('checkout', '-q', '--detach');

    expect(await resolveHeadCommit(repo.dir)).toBe(head);
  });

  test('throws before the first commit', async () => {
    const repo = await createTestRepo();

    await expect(resolveHeadCommit(repo.dir)).rejects.toThrow();
  });

  test('throws outside a git repository', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'vf-not-a-repo-'));

    await expect(resolveHeadCommit(dir)).rejects.toThrow();
  });
});
