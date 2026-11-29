import { beforeEach, describe, expect, test, vi } from 'vitest';
import type * as FsModule from '../../../effects/fs/index.js';
import { makeDirectory, writeTextFile } from '../../../effects/fs/index.js';

import { writeChangeset } from '../write-changeset.js';

vi.mock('../../../effects/fs/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof FsModule>()),
  makeDirectory: vi.fn().mockResolvedValue(undefined),
  writeTextFile: vi.fn().mockResolvedValue(undefined),
}));

const BASE_CHANGESET = {
  bumpType: 'minor' as const,
  packages: ['pkg-a', 'pkg-b'],
  message: 'Add new feature',
};

describe('writeChangeset', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('creates the directory for the file before writing', async () => {
    await writeChangeset(BASE_CHANGESET, '/some/dir/changeset.md');

    expect(makeDirectory).toHaveBeenCalledWith('/some/dir');
    const makeDirectoryOrder =
      vi.mocked(makeDirectory).mock.invocationCallOrder[0] ?? 0;
    const writeTextFileOrder =
      vi.mocked(writeTextFile).mock.invocationCallOrder[0] ?? 0;
    expect(makeDirectoryOrder).toBeLessThan(writeTextFileOrder);
  });

  test('writes the serialized changeset to the provided file path', async () => {
    await writeChangeset(BASE_CHANGESET, '/some/dir/changeset.md');

    expect(writeTextFile).toHaveBeenCalledExactlyOnceWith(
      '/some/dir/changeset.md',
      '---\nbumpType: minor\npackages:\n  - pkg-a\n  - pkg-b\n---\n\nAdd new feature\n',
    );
  });
});
