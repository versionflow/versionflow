import { describe, expect, test } from 'vitest';

import { createTestRepo } from '../../../test-support/create-test-repo.js';
import { listRemotes } from '../list-remotes.js';

describe('listRemotes', () => {
  test('returns an empty list when there are no remotes', async () => {
    const repo = await createTestRepo();

    expect(await listRemotes(repo.dir)).toEqual([]);
  });

  test('returns configured remote names', async () => {
    const repo = await createTestRepo();
    await repo.git('remote', 'add', 'origin', 'https://example.test/r.git');

    expect(await listRemotes(repo.dir)).toEqual(['origin']);
  });
});
