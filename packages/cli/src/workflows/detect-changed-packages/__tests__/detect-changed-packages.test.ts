import { describe, expect, test, vi } from 'vitest';

import type { PackagesState } from '../../../shared/types/packages-state.js';
import type { VersionflowConfig } from '@versionflow/config';
import type * as GitModule from '../../../effects/git/index.js';
import { detectChangedPackages } from '../detect-changed-packages.js';

// A repository root, no remotes and no refs: detection reaches the workspace
// read without a base to diff, and no real git runs.
vi.mock('../../../effects/git/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof GitModule>()),
  readCurrentBranch: () => Promise.resolve({ branch: 'feature' }),
  getGitRoot: () => Promise.resolve('/repo'),
  listRemotes: () => Promise.resolve([]),
  listExistingRefs: () => Promise.resolve(new Map<string, string>()),
  getWorkingTreeChangedFiles: () => Promise.resolve(['packages/app/a.ts']),
}));

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    stable: { type: 'stable', releaseBranch: 'main', include: ['app'] },
  },
};

describe('detectChangedPackages', () => {
  test('a failed workspace read is no suggestion, not a failure', async () => {
    const readPackages = vi.fn(
      (): Promise<PackagesState> =>
        Promise.reject(new Error('workspace unreadable')),
    );

    await expect(
      detectChangedPackages(CONFIG, readPackages),
    ).resolves.toBeUndefined();
    expect(readPackages).toHaveBeenCalledTimes(1);
  });
});
