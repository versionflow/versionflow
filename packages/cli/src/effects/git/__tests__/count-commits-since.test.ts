import { describe, expect, test } from 'vitest';

import { createTestRepo } from '../../../test-support/create-test-repo.js';
import { countCommitsSince } from '../count-commits-since.js';

describe('countCommitsSince', () => {
  test('counts commits HEAD has that the ref does not', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');
    await repo.git('checkout', '-q', '-b', 'feat/x');
    await repo.write('b.txt', 'b');
    await repo.commit('second');
    await repo.write('c.txt', 'c');
    await repo.commit('third');

    expect(await countCommitsSince('main', repo.dir)).toBe(2);
  });

  test('returns undefined for a ref that does not exist', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');

    expect(await countCommitsSince('nope/nope', repo.dir)).toBeUndefined();
  });
});
