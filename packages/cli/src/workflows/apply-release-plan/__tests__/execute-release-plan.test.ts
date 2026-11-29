import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { PackagesState } from '../../../shared/types/packages-state.js';
import type { ReleasePlan } from '../../../shared/types/release.js';
import { executeReleasePlan } from '../execute-release-plan.js';
import { removeFile, writeTextFile } from '../../../effects/fs/index.js';
import { removeReleasedChangesets } from '../remove-released-changesets.js';
import { updateChangelogs } from '../update-changelogs.js';
import { updateFlowStates } from '../update-flow-states.js';
import { updatePkgJsonFiles } from '../update-pkg-json-files.js';
import type * as FsModule from '../../../effects/fs/index.js';

vi.mock('../../../effects/fs/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof FsModule>()),
  writeTextFile: vi.fn(),
  removeFile: vi.fn(),
}));

vi.mock('../update-pkg-json-files.js', () => ({
  updatePkgJsonFiles: vi.fn(),
}));

vi.mock('../update-flow-states.js', () => ({
  updateFlowStates: vi.fn(),
}));

vi.mock('../update-changelogs.js', () => ({
  updateChangelogs: vi.fn(),
}));

vi.mock('../remove-released-changesets.js', () => ({
  removeReleasedChangesets: vi.fn(),
}));

const mockedUpdatePkgJsonFiles = vi.mocked(updatePkgJsonFiles);
const mockedUpdateFlowStates = vi.mocked(updateFlowStates);
const mockedUpdateChangelogs = vi.mocked(updateChangelogs);
const mockedRemoveReleasedChangesets = vi.mocked(removeReleasedChangesets);
const mockedWriteFile = vi.mocked(writeTextFile);
const mockedUnlink = vi.mocked(removeFile);

const EMPTY_RELEASE_PLAN: ReleasePlan = {
  packagesToRelease: {},
  versionSpecifiersToUpdate: {},
  changesetPathsToRemove: [],
  updatedFlowStates: {},
};

const PACKAGES_STATE: PackagesState = {};

describe('executeReleasePlan', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedUpdateChangelogs.mockResolvedValue(undefined);
    mockedRemoveReleasedChangesets.mockResolvedValue(undefined);
  });

  test('returns the files each stage touched', async () => {
    mockedUpdatePkgJsonFiles.mockImplementation(
      (_plan, _state, originalFiles) => {
        originalFiles['/repo/a/package.json'] = '{"version":"1.0.0"}';
        originalFiles['/repo/b/package.json'] = '{"version":"1.0.0"}';
        return Promise.resolve();
      },
    );
    mockedUpdateFlowStates.mockImplementation((_plan, originalFiles) => {
      originalFiles['/repo/.versionflow/main/state.json'] = undefined;
      return Promise.resolve();
    });
    mockedUpdateChangelogs.mockImplementation((_plan, originalFiles) => {
      originalFiles['/repo/a/CHANGELOG.md'] = '# a\n';
      return Promise.resolve();
    });
    mockedRemoveReleasedChangesets.mockImplementation(
      (_plan, originalFiles) => {
        originalFiles['/repo/.versionflow/main/x.md'] = '---\n---\n';
        return Promise.resolve();
      },
    );

    await expect(
      executeReleasePlan(PACKAGES_STATE, EMPTY_RELEASE_PLAN),
    ).resolves.toEqual({
      packageJsonFiles: ['/repo/a/package.json', '/repo/b/package.json'],
      flowStateFiles: ['/repo/.versionflow/main/state.json'],
      changelogFiles: ['/repo/a/CHANGELOG.md'],
      removedChangesetFiles: ['/repo/.versionflow/main/x.md'],
    });
  });

  test('restores the original file and rethrows unchanged when rollback fully succeeds', async () => {
    const originalError = new Error('stage failed');

    mockedUpdatePkgJsonFiles.mockImplementation(
      (_plan, _state, originalFiles) => {
        originalFiles['/repo/a/package.json'] = '{"version":"1.0.0"}';
        return Promise.resolve();
      },
    );
    mockedUpdateFlowStates.mockRejectedValue(originalError);
    mockedWriteFile.mockResolvedValue(undefined);

    await expect(
      executeReleasePlan(PACKAGES_STATE, EMPTY_RELEASE_PLAN),
    ).rejects.toBe(originalError);

    expect(mockedWriteFile).toHaveBeenCalledWith(
      '/repo/a/package.json',
      '{"version":"1.0.0"}',
    );
  });

  test('attempts every restore, preserves the original error as cause, and names the unrestored file when a restore fails', async () => {
    const originalError = new Error('stage failed');
    const restoreError = new Error('EACCES: permission denied');

    mockedUpdatePkgJsonFiles.mockImplementation(
      (_plan, _state, originalFiles) => {
        // `b`'s restore fails, but it is not last in iteration order — `c`
        // comes after it. Without a per-file guard around each restore, an
        // unhandled rejection on `b` would abort the loop and `c` would
        // never be attempted, so this ordering is what makes the "every
        // restore is still attempted" assertions below actually prove
        // something.
        originalFiles['/repo/a/package.json'] = '{"version":"1.0.0"}';
        originalFiles['/repo/b/package.json'] = '{"version":"2.0.0"}';
        originalFiles['/repo/c/package.json'] = '{"version":"3.0.0"}';
        return Promise.resolve();
      },
    );
    mockedUpdateFlowStates.mockRejectedValue(originalError);
    mockedWriteFile.mockImplementation((filePath) => {
      if (filePath === '/repo/b/package.json') {
        return Promise.reject(restoreError);
      }
      return Promise.resolve();
    });

    const thrown: unknown = await executeReleasePlan(
      PACKAGES_STATE,
      EMPTY_RELEASE_PLAN,
    ).catch((error: unknown) => error);

    // All three restores were attempted, even though the middle one failed.
    expect(mockedWriteFile).toHaveBeenCalledWith(
      '/repo/a/package.json',
      '{"version":"1.0.0"}',
    );
    expect(mockedWriteFile).toHaveBeenCalledWith(
      '/repo/b/package.json',
      '{"version":"2.0.0"}',
    );
    expect(mockedWriteFile).toHaveBeenCalledWith(
      '/repo/c/package.json',
      '{"version":"3.0.0"}',
    );

    // The rejection names the file that could not be restored and keeps the
    // original failure as its cause.
    expect(thrown).toBeInstanceOf(Error);
    expect(thrown).toMatchObject({
      name: 'ReleaseRollbackError',
      unrestoredFilePaths: ['/repo/b/package.json'],
      cause: originalError,
    });
  });

  test('deletes a file that did not exist before the run, as part of rollback', async () => {
    const originalError = new Error('stage failed');

    mockedUpdatePkgJsonFiles.mockImplementation(
      (_plan, _state, originalFiles) => {
        originalFiles['/repo/new/package.json'] = undefined;
        return Promise.resolve();
      },
    );
    mockedUpdateFlowStates.mockRejectedValue(originalError);
    mockedUnlink.mockResolvedValue(undefined);

    await expect(
      executeReleasePlan(PACKAGES_STATE, EMPTY_RELEASE_PLAN),
    ).rejects.toBe(originalError);

    expect(mockedUnlink).toHaveBeenCalledWith('/repo/new/package.json');
  });

  test('treats a missing file as already rolled back rather than unrestored', async () => {
    const originalError = new Error('stage failed');
    const enoent: NodeJS.ErrnoException = Object.assign(
      new Error(
        "ENOENT: no such file or directory, unlink '/repo/new/state.json'",
      ),
      { code: 'ENOENT' },
    );

    // A stage can record a file as "did not exist before" and then fail
    // before creating it — the flow-state writer records first, writes
    // second. Unlinking it fails with ENOENT, but "the file is not there"
    // is precisely the state rollback wanted, so it must not be reported as
    // needing manual review.
    mockedUpdatePkgJsonFiles.mockImplementation(
      (_plan, _state, originalFiles) => {
        originalFiles['/repo/new/state.json'] = undefined;
        return Promise.resolve();
      },
    );
    mockedUpdateFlowStates.mockRejectedValue(originalError);
    mockedUnlink.mockRejectedValue(enoent);

    await expect(
      executeReleasePlan(PACKAGES_STATE, EMPTY_RELEASE_PLAN),
    ).rejects.toBe(originalError);
  });
});
