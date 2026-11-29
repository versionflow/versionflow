import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { PackagesState } from '../../../shared/types/packages-state.js';
import type { VersionflowConfig } from '@versionflow/config';
import type * as GitModule from '../../../effects/git/index.js';
import { getChangedPackages } from '../get-changed-packages.js';

const mocks = vi.hoisted(() => ({
  getGitRoot: vi.fn<() => Promise<string | undefined>>(),
}));

// No remotes and no refs, so there is no base to diff and only the working
// tree counts; no real git runs.
vi.mock('../../../effects/git/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof GitModule>()),
  getGitRoot: mocks.getGitRoot,
  listRemotes: () => Promise.resolve([]),
  listExistingRefs: () => Promise.resolve(new Map<string, string>()),
  getWorkingTreeChangedFiles: () => Promise.resolve(['packages/app/a.ts']),
}));

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    stable: { type: 'stable', releaseBranch: 'main', include: ['app'] },
  },
};

const PACKAGES_STATE: PackagesState = {
  app: {
    packageJson: { name: 'app', version: '1.0.0' },
    absoluteDirPath: '/repo/packages/app',
    dependencies: {},
  },
};

describe('getChangedPackages', () => {
  beforeEach(() => {
    mocks.getGitRoot.mockReset();
  });

  test('does not read the workspace packages when there is no repository root', async () => {
    mocks.getGitRoot.mockResolvedValue(undefined);
    const readPackages = vi.fn(() => Promise.resolve(PACKAGES_STATE));

    await expect(
      getChangedPackages({
        config: CONFIG,
        currentBranch: 'feature',
        readPackages,
      }),
    ).resolves.toBeUndefined();
    expect(readPackages).not.toHaveBeenCalled();
  });

  test('reads the workspace packages once when there is a repository root', async () => {
    mocks.getGitRoot.mockResolvedValue('/repo');
    const readPackages = vi.fn(() => Promise.resolve(PACKAGES_STATE));

    await expect(
      getChangedPackages({
        config: CONFIG,
        currentBranch: 'feature',
        readPackages,
      }),
    ).resolves.toEqual({ packageNames: new Set(['app']), baseRef: undefined });
    expect(readPackages).toHaveBeenCalledTimes(1);
  });
});
