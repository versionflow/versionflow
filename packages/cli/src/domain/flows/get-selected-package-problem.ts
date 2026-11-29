import type { VersionflowConfig } from '@versionflow/config';
import { pkgName } from '../formatting/index.js';

/**
 * What is wrong with a package named through `option`: it is not in the
 * workspace, or no release flow includes it. `undefined` when it is in both.
 */
export function getSelectedPackageProblem({
  packageName,
  option,
  workspacePackageNames,
  config,
}: {
  packageName: string;
  option: string;
  workspacePackageNames: ReadonlySet<string>;
  config: VersionflowConfig;
}): string | undefined {
  if (!workspacePackageNames.has(packageName)) {
    return `Package "${pkgName(packageName)}" passed to ${option} is not in the workspace`;
  }

  const isInAnyFlow = Object.values(config.releaseFlows).some((flow) =>
    flow.include.includes(packageName),
  );

  if (!isInAnyFlow) {
    return `Package "${pkgName(packageName)}" passed to ${option} is not included in any release flow`;
  }

  return undefined;
}
