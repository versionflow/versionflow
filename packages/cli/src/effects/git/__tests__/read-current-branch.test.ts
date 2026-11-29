import { describe, expect, test, vi } from 'vitest';

import os from 'node:os';

import type * as SimpleGitModule from 'simple-git';
import { createTestRepo } from '../../../test-support/create-test-repo.js';
import { readCurrentBranch } from '../read-current-branch.js';

const mocks = vi.hoisted(() => ({ simpleGit: vi.fn() }));

// git runs for real. The spy shows how it was asked, and lets a test replace one answer with
// one a real repository does not give.
vi.mock('simple-git', async (importOriginal) => {
  const actual = await importOriginal<typeof SimpleGitModule>();
  mocks.simpleGit.mockImplementation(actual.simpleGit);

  return { ...actual, simpleGit: mocks.simpleGit };
});

describe('readCurrentBranch', () => {
  test('returns the checked out branch, asking git with the block timeout', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');

    expect(await readCurrentBranch({ cwd: repo.dir })).toEqual({
      branch: 'main',
    });
    expect(mocks.simpleGit).toHaveBeenLastCalledWith({
      baseDir: repo.dir,
      timeout: { block: 5000 },
    });
  });

  test('returns the same branch, asking git without the block timeout, when blockTimeout is false', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');

    expect(
      await readCurrentBranch({ cwd: repo.dir, blockTimeout: false }),
    ).toEqual({ branch: 'main' });
    expect(mocks.simpleGit).toHaveBeenLastCalledWith({ baseDir: repo.dir });
  });

  test('returns a problem in detached HEAD instead of exiting', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'a');
    await repo.commit('first');
    const sha = await repo.git('rev-parse', 'HEAD');
    await repo.git('checkout', '-q', sha);

    expect(await readCurrentBranch({ cwd: repo.dir })).toEqual({
      problem: {
        message:
          'Cannot determine branch name in detached HEAD state. Please check out a named branch and retry.',
      },
    });
  });

  test("returns a problem carrying git's error outside a repository", async () => {
    const prefix = 'Failed to get current git branch: ';
    const result = await readCurrentBranch({ cwd: os.tmpdir() });

    expect('problem' in result).toBe(true);
    if ('problem' in result) {
      expect(result.problem.message.startsWith(prefix)).toBe(true);
      expect(result.problem.message.length).toBeGreaterThan(prefix.length);
    }
  });

  test('returns a problem on an unborn HEAD', async () => {
    const repo = await createTestRepo();

    expect('problem' in (await readCurrentBranch({ cwd: repo.dir }))).toBe(
      true,
    );
  });

  test('reports an empty answer as no branch', async () => {
    mocks.simpleGit.mockReturnValueOnce({
      revparse: () => Promise.resolve(''),
    });

    expect(await readCurrentBranch({ cwd: '/repo' })).toEqual({
      problem: {
        message:
          'Cannot determine branch name in detached HEAD state. Please check out a named branch and retry.',
      },
    });
  });

  test('reports a non-Error rejection as an unknown error', async () => {
    mocks.simpleGit.mockReturnValueOnce({
      revparse: vi.fn().mockRejectedValue('boom'),
    });

    expect(await readCurrentBranch({ cwd: '/repo' })).toEqual({
      problem: { message: 'Failed to get current git branch: Unknown error' },
    });
  });
});
