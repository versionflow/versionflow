import { describe, expect, test } from 'vitest';

import { createTestRepo } from '../../../test-support/create-test-repo.js';
import { createLightweightTag } from '../create-lightweight-tag.js';

describe('createLightweightTag', () => {
  test('creates a lightweight tag on the given commit', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');
    const first = await repo.git('rev-parse', 'HEAD');
    await repo.write('b.txt', 'b');
    await repo.commit('second');

    await createLightweightTag('@scope/a@1.0.0', first, repo.dir);

    expect(await repo.git('cat-file', '-t', '@scope/a@1.0.0')).toBe('commit');
    expect(await repo.git('rev-parse', '@scope/a@1.0.0')).toBe(first);
  });

  test('stays lightweight when tag.gpgSign is configured', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');
    const head = await repo.git('rev-parse', 'HEAD');
    await repo.git('config', 'tag.gpgSign', 'true');

    await createLightweightTag('a@1.0.0', head, repo.dir);

    expect(await repo.git('cat-file', '-t', 'a@1.0.0')).toBe('commit');
  });

  test('works in a detached HEAD', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');
    const head = await repo.git('rev-parse', 'HEAD');
    await repo.git('checkout', '-q', '--detach');

    await createLightweightTag('a@1.0.0', head, repo.dir);

    expect(await repo.git('rev-parse', 'a@1.0.0')).toBe(head);
  });

  test('refuses to move an existing tag', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');
    const first = await repo.git('rev-parse', 'HEAD');
    await repo.git('tag', 'a@1.0.0');
    await repo.write('b.txt', 'b');
    await repo.commit('second');
    const second = await repo.git('rev-parse', 'HEAD');

    await expect(
      createLightweightTag('a@1.0.0', second, repo.dir),
    ).rejects.toThrow();
    expect(await repo.git('rev-parse', 'a@1.0.0')).toBe(first);
  });
});
