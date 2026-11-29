import { describe, expect, test } from 'vitest';

import { createTestRepo } from '../../../test-support/create-test-repo.js';
import { listExistingRefs } from '../list-existing-refs.js';

describe('listExistingRefs', () => {
  test('maps every local branch to its commit', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');
    await repo.git('branch', 'release/next');

    const refs = await listExistingRefs(repo.dir);
    const head = await repo.git('rev-parse', 'HEAD');

    expect(refs.get('main')).toBe(head);
    expect(refs.get('release/next')).toBe(head);
    expect(refs.has('does-not-exist')).toBe(false);
  });

  test('also maps remote-tracking branches to their commit', async () => {
    const origin = await createTestRepo();
    await origin.write('a.txt', 'a');
    await origin.commit('first');

    const repo = await createTestRepo();
    await repo.git('remote', 'add', 'origin', origin.dir);
    await repo.git('fetch', '-q', 'origin');

    const refs = await listExistingRefs(repo.dir);
    const originHead = await origin.git('rev-parse', 'HEAD');

    expect(refs.get('origin/main')).toBe(originHead);
  });
});
