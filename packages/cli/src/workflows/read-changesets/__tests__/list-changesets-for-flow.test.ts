import { beforeEach, describe, expect, test, vi } from 'vitest';

import { directoryExists, listDirectory } from '../../../effects/fs/index.js';
import type * as FsModule from '../../../effects/fs/index.js';
import { listChangesetsForFlow } from '../list-changesets-for-flow.js';

vi.mock('../../../effects/fs/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof FsModule>()),
  directoryExists: vi.fn(),
  listDirectory: vi.fn(),
}));

vi.mock('../../../effects/process/index.js', () => ({
  getWorkspaceRoot: vi.fn(() => '/repo'),
}));

const mockedDirectoryExists = vi.mocked(directoryExists);
const mockedListDirectory = vi.mocked(listDirectory);

describe('listChangesetsForFlow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedDirectoryExists.mockResolvedValue(true);
  });

  test('returns the .md files in file-name order whatever order the listing gives', async () => {
    mockedListDirectory.mockResolvedValue([
      'state.json',
      'c.md',
      'b.md',
      'B.md',
      'a.md',
    ]);

    expect(await listChangesetsForFlow('stable')).toEqual([
      'B.md',
      'a.md',
      'b.md',
      'c.md',
    ]);
    expect(mockedListDirectory).toHaveBeenCalledWith(
      '/repo/.versionflow/stable',
    );
  });

  test('returns nothing when the flow has no directory', async () => {
    mockedDirectoryExists.mockResolvedValue(false);

    expect(await listChangesetsForFlow('stable')).toEqual([]);
    expect(mockedListDirectory).not.toHaveBeenCalled();
  });
});
