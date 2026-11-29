import { describe, expect, test } from 'vitest';

import type { GitTagCandidate } from '../../../shared/types/git-tags.js';
import { createGitTags } from '../create-git-tags.js';
import { createTestRepo } from '../../../test-support/create-test-repo.js';

function candidate(
  packageName: string,
  reason: GitTagCandidate['reason'] = 'published',
): GitTagCandidate {
  return { flow: 'main', packageName, version: '1.0.0', reason };
}

async function createRepoWithCommit() {
  const repo = await createTestRepo();
  await repo.write('a.txt', 'a');
  await repo.commit('first');

  return repo;
}

async function listTags(repo: { git(...args: string[]): Promise<string> }) {
  const output = await repo.git('tag', '--list');

  return output === '' ? [] : output.split('\n');
}

describe('createGitTags', () => {
  test('creates lightweight tags on HEAD', async () => {
    const repo = await createRepoWithCommit();
    const head = await repo.git('rev-parse', 'HEAD');

    const tags = await createGitTags({
      candidates: [candidate('@s/a'), candidate('@s/b', 'catchUp')],
      dryRun: false,
      cwd: repo.dir,
    });

    expect(tags.map((tag) => [tag.name, tag.outcome, tag.commit])).toEqual([
      ['@s/a@1.0.0', 'created', head],
      ['@s/b@1.0.0', 'created', head],
    ]);
    expect(await repo.git('cat-file', '-t', '@s/a@1.0.0')).toBe('commit');
    expect(await repo.git('rev-parse', '@s/b@1.0.0')).toBe(head);
  });

  test('a dry run plans the tags and creates none', async () => {
    const repo = await createRepoWithCommit();

    const tags = await createGitTags({
      candidates: [candidate('a')],
      dryRun: true,
      cwd: repo.dir,
    });

    expect(tags.map((tag) => tag.outcome)).toEqual(['pending']);
    expect(await listTags(repo)).toEqual([]);
  });

  test('a re-run creates nothing new', async () => {
    const repo = await createRepoWithCommit();
    const options = { candidates: [candidate('a')], dryRun: false };

    await createGitTags({ ...options, cwd: repo.dir });
    const rerun = await createGitTags({ ...options, cwd: repo.dir });

    expect(rerun.map((tag) => tag.outcome)).toEqual(['alreadyExists']);
    expect(await listTags(repo)).toEqual(['a@1.0.0']);
  });

  test('leaves a conflicting tag where it is', async () => {
    const repo = await createRepoWithCommit();
    const first = await repo.git('rev-parse', 'HEAD');
    await repo.git('tag', '-a', '-m', 'by hand', 'a@1.0.0');
    await repo.write('b.txt', 'b');
    await repo.commit('second');

    const [tag] = await createGitTags({
      candidates: [candidate('a')],
      dryRun: false,
      cwd: repo.dir,
    });

    expect(tag).toMatchObject({ outcome: 'conflict', existingCommit: first });
    expect(await repo.git('rev-parse', 'a@1.0.0^{commit}')).toBe(first);
  });

  test('an annotated tag on HEAD counts as existing', async () => {
    const repo = await createRepoWithCommit();
    await repo.git('tag', '-a', '-m', 'by hand', 'a@1.0.0');

    const [tag] = await createGitTags({
      candidates: [candidate('a')],
      dryRun: false,
      cwd: repo.dir,
    });

    expect(tag?.outcome).toBe('alreadyExists');
  });

  test('a tag that cannot be created fails without stopping the others', async () => {
    const repo = await createRepoWithCommit();

    const tags = await createGitTags({
      candidates: [candidate('bad..name'), candidate('good')],
      dryRun: false,
      cwd: repo.dir,
    });

    expect(tags.map((tag) => [tag.name, tag.outcome])).toEqual([
      ['bad..name@1.0.0', 'failed'],
      ['good@1.0.0', 'created'],
    ]);
    const [bad] = tags;
    expect(bad?.outcome === 'failed' ? bad.error : undefined).toEqual(
      expect.any(String),
    );
  });

  test('every tag fails when HEAD cannot be resolved', async () => {
    const repo = await createTestRepo();

    const tags = await createGitTags({
      candidates: [candidate('a')],
      dryRun: false,
      cwd: repo.dir,
    });

    expect(tags).toEqual([
      expect.objectContaining({
        name: 'a@1.0.0',
        commit: '',
        outcome: 'failed',
        error: expect.stringContaining('Could not resolve HEAD') as string,
      }),
    ]);
  });
});
