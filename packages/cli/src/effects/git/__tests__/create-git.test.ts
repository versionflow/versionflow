import { describe, expect, test, vi } from 'vitest';

import type * as ProcessModule from '../../process/index.js';
import { createGit } from '../create-git.js';

const mocks = vi.hoisted(() => ({
  simpleGit: vi.fn(),
}));

vi.mock('simple-git', () => ({ simpleGit: mocks.simpleGit }));

vi.mock('../../process/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof ProcessModule>()),
  getWorkspaceRoot: () => '/workspace',
}));

describe('createGit', () => {
  test('applies the block timeout by default', () => {
    createGit('/repo');

    expect(mocks.simpleGit).toHaveBeenLastCalledWith({
      baseDir: '/repo',
      timeout: { block: 5000 },
    });
  });

  test('applies the block timeout when blockTimeout is true', () => {
    createGit('/repo', { blockTimeout: true });

    expect(mocks.simpleGit).toHaveBeenLastCalledWith({
      baseDir: '/repo',
      timeout: { block: 5000 },
    });
  });

  test('applies no timeout when blockTimeout is false', () => {
    createGit('/repo', { blockTimeout: false });

    expect(mocks.simpleGit).toHaveBeenLastCalledWith({ baseDir: '/repo' });
  });

  test('runs in the workspace root when no directory is given', () => {
    createGit();

    expect(mocks.simpleGit).toHaveBeenLastCalledWith({
      baseDir: '/workspace',
      timeout: { block: 5000 },
    });
  });
});
