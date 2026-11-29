import type { PackagesState } from '../../shared/types/packages-state.js';
import type { VersionflowConfig } from '@versionflow/config';

/** A package can be snapshotted when a release flow includes it and it is not private. */
export function isSnapshotSelectable({
  packageName,
  config,
  packagesState,
}: {
  packageName: string;
  config: VersionflowConfig;
  packagesState: PackagesState;
}): boolean {
  const packageState = packagesState[packageName];

  return (
    packageState !== undefined &&
    packageState.packageJson.private !== true &&
    Object.values(config.releaseFlows).some((flow) =>
      flow.include.includes(packageName),
    )
  );
}
