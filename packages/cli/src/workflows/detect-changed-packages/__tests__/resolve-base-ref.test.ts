import { describe, expect, test } from 'vitest';

import type { VersionflowConfig } from '@versionflow/config';
import { createTestRepo } from '../../../test-support/create-test-repo.js';
import { resolveBaseRef } from '../resolve-base-ref.js';

const STABLE_CONFIG: VersionflowConfig = {
  releaseFlows: {
    stable: { type: 'stable', releaseBranch: 'main', include: ['pkg-a'] },
  },
};

const TWO_BRANCH_CONFIG: VersionflowConfig = {
  releaseFlows: {
    app: {
      type: 'prerelease',
      stableReleaseBranch: 'main',
      prereleaseStages: {
        next: { tag: 'next', releaseBranch: 'release/next' },
      },
      include: ['pkg-a'],
    },
  },
};

describe('resolveBaseRef', () => {
  test('picks the branch the working branch forked from', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');
    await repo.git('checkout', '-q', '-b', 'feat/x');
    await repo.write('b.txt', 'b');
    await repo.commit('second');

    expect(
      await resolveBaseRef({
        config: STABLE_CONFIG,
        currentBranch: 'feat/x',
        cwd: repo.dir,
      }),
    ).toBe('main');
  });

  test('prefers the nearer fork point when several release branches exist', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');

    // release/next diverges from main long ago.
    await repo.git('checkout', '-q', '-b', 'release/next');
    await repo.write('n1.txt', 'n1');
    await repo.commit('next one');

    // main then advances well past that divergence.
    await repo.git('checkout', '-q', 'main');
    for (const index of [1, 2, 3, 4, 5]) {
      await repo.write(`m${String(index)}.txt`, 'm');
      await repo.commit(`main ${String(index)}`);
    }

    // A hotfix cut from release/next must resolve to release/next, not main.
    await repo.git('checkout', '-q', 'release/next');
    await repo.git('checkout', '-q', '-b', 'hotfix');
    await repo.write('h.txt', 'h');
    await repo.commit('hotfix');

    expect(
      await resolveBaseRef({
        config: TWO_BRANCH_CONFIG,
        currentBranch: 'hotfix',
        cwd: repo.dir,
      }),
    ).toBe('release/next');
  });

  test('returns undefined when no candidate ref exists', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');
    await repo.git('branch', '-m', 'main', 'trunk');

    expect(
      await resolveBaseRef({
        config: STABLE_CONFIG,
        currentBranch: 'trunk',
        cwd: repo.dir,
      }),
    ).toBeUndefined();
  });

  test('on a release branch itself, does not pick that branch', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');

    expect(
      await resolveBaseRef({
        config: STABLE_CONFIG,
        currentBranch: 'main',
        cwd: repo.dir,
      }),
    ).toBeUndefined();
  });

  test('a stacked branch resolves to the configured release branch, not its parent', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');
    await repo.git('checkout', '-q', '-b', 'feat/a');
    await repo.write('b.txt', 'b');
    await repo.commit('a');
    await repo.git('checkout', '-q', '-b', 'feat/b');
    await repo.write('c.txt', 'c');
    await repo.commit('b');

    expect(
      await resolveBaseRef({
        config: STABLE_CONFIG,
        currentBranch: 'feat/b',
        cwd: repo.dir,
      }),
    ).toBe('main');
  });

  test('returns undefined on an unborn HEAD, with no current branch to exclude', async () => {
    const repo = await createTestRepo();

    // No commit at all yet — the first-run path right after `init`. No local
    // ref for `main` exists to resolve, so no candidate ranks, regardless of
    // there being no current branch name either.
    expect(
      await resolveBaseRef({
        config: STABLE_CONFIG,
        currentBranch: undefined,
        cwd: repo.dir,
      }),
    ).toBeUndefined();
  });

  test('a remote-tracking ref remains a candidate when the current branch is the release branch itself', async () => {
    const origin = await createTestRepo();
    await origin.write('a.txt', 'a');
    await origin.commit('first');

    const repo = await createTestRepo();
    await repo.git('remote', 'add', 'origin', origin.dir);
    await repo.git('fetch', '-q', 'origin');
    await repo.git('checkout', '-q', '-B', 'main', 'origin/main');
    await repo.write('b.txt', 'b');
    await repo.commit('unpushed');

    // Local `main` is excluded because it IS the current branch, leaving
    // `origin/main` as the only viable candidate — this only resolves if
    // listExistingRefs actually reports refs/remotes entries.
    expect(
      await resolveBaseRef({
        config: STABLE_CONFIG,
        currentBranch: 'main',
        cwd: repo.dir,
      }),
    ).toBe('origin/main');
  });

  test('deduplicates a remote-tracking ref that matches local by SHA, and the local name wins', async () => {
    const origin = await createTestRepo();
    await origin.write('a.txt', 'a');
    await origin.commit('first');

    const repo = await createTestRepo();
    await repo.git('remote', 'add', 'origin', origin.dir);
    await repo.git('fetch', '-q', 'origin');
    await repo.git('checkout', '-q', '-B', 'main', 'origin/main');
    await repo.git('checkout', '-q', '-b', 'feat/x');
    await repo.write('b.txt', 'b');
    await repo.commit('second');

    // Local `main` and `origin/main` point at the identical commit here, so
    // the SHA-deduplicated candidate set has exactly one entry, and it must
    // be the local name, not the remote-tracking one.
    expect(
      await resolveBaseRef({
        config: STABLE_CONFIG,
        currentBranch: 'feat/x',
        cwd: repo.dir,
      }),
    ).toBe('main');
  });

  test('a stale branch left at an ancestor of HEAD is never chosen', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');
    await repo.git('checkout', '-q', '-b', 'feat/x');
    await repo.write('early.txt', 'early');
    await repo.commit('early');
    await repo.git('branch', 'wip-marker');
    await repo.write('late.txt', 'late');
    await repo.commit('late');

    // wip-marker is nearer by distance, so an implementation that ranked all
    // local branches would pick it and lose the `early` commit entirely.
    expect(
      await resolveBaseRef({
        config: STABLE_CONFIG,
        currentBranch: 'feat/x',
        cwd: repo.dir,
      }),
    ).toBe('main');
  });
});
