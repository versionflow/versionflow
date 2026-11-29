import type {
  UnsavedChangeset,
  WrittenChangeset,
} from '../../shared/types/changeset.js';
import type { VersionflowConfig } from '@versionflow/config';
import {
  buildChangesetId,
  getFlowChangesetsDirectory,
} from '../../domain/changesets/index.js';
import path from 'node:path';
import { writeChangeset } from './write-changeset.js';
import { getWorkspaceRoot } from '../../effects/process/index.js';

/**
 * Write the changeset once per flow that includes any of its packages, each
 * copy listing only that flow's packages. Prints nothing.
 *
 * @returns The changesets written, in config flow order
 */
export async function writeChangesetFiles(
  config: VersionflowConfig,
  changeset: UnsavedChangeset,
): Promise<WrittenChangeset[]> {
  // A file name only has to be unlikely to clash, so `Math.random` is enough.
  const randomNumber = () => Math.floor(Math.random() * 2 ** 32);
  const changesetId = buildChangesetId(
    [randomNumber(), randomNumber(), randomNumber()],
    Date.now(),
  );

  const workspaceRoot = getWorkspaceRoot();
  const written: WrittenChangeset[] = [];

  for (const [flowName, flowConfig] of Object.entries(config.releaseFlows)) {
    const changesetAbsolutePath = path.join(
      getFlowChangesetsDirectory(workspaceRoot, flowName),
      `${changesetId}.md`,
    );

    const releaseFlowPackages = changeset.packages.filter((pkgName) =>
      flowConfig.include.includes(pkgName),
    );

    if (releaseFlowPackages.length === 0) {
      // The changeset does not include packages from this release flow
      continue;
    }

    const flowChangeset = { ...changeset, packages: releaseFlowPackages };

    await writeChangeset(flowChangeset, changesetAbsolutePath);

    written.push({
      flow: flowName,
      changeset: { ...flowChangeset, absoluteFilePath: changesetAbsolutePath },
    });
  }

  return written;
}
