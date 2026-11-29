import { makeDirectory, writeTextFile } from '../../effects/fs/index.js';

import type { UnsavedChangeset } from '../../shared/types/changeset.js';
import path from 'node:path';
import { serializeChangeset } from '../../domain/changesets/index.js';

export async function writeChangeset(
  changeset: UnsavedChangeset,
  fileAbsolutePath: string,
): Promise<void> {
  const fileContent = serializeChangeset(changeset);

  // Make sure the directory for changeset exists before writing
  await makeDirectory(path.dirname(fileAbsolutePath));

  await writeTextFile(fileAbsolutePath, fileContent);
}
