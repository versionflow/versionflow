import { directoryExists, listDirectory } from '../../effects/fs/index.js';
import { getFlowChangesetsDirectory } from '../../domain/changesets/index.js';
import { getWorkspaceRoot } from '../../effects/process/index.js';
import { compareCodePoints } from '../../domain/ordering/index.js';

/**
 * The changeset file names of a flow, in file-name order (code points), which
 * is the same on every machine.
 */
export async function listChangesetsForFlow(
  flowName: string,
): Promise<string[]> {
  const changesetDirectory = getFlowChangesetsDirectory(
    getWorkspaceRoot(),
    flowName,
  );

  if (!(await directoryExists(changesetDirectory))) {
    return [];
  }

  const filesInDirectory = await listDirectory(changesetDirectory);

  return filesInDirectory
    .filter((fileName) => fileName.endsWith('.md'))
    .sort(compareCodePoints);
}
