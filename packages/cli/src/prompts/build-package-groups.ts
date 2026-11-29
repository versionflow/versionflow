import type { PackageGroup } from './prompt-select-packages.js';
import type { VersionflowConfig } from '@versionflow/config';

import { branchName, flowName } from '../domain/formatting/index.js';

const CHANGED_GROUP_KEY = 'changed';

/**
 * The package groups a package prompt shows: one per flow, in config order,
 * holding the flow's packages.
 *
 * When some, but not all, of those packages are in `changedPackages`, the
 * changed ones are moved into a group of their own at the top, labelled with
 * `baseRef` and each carrying its flow as a hint. They are moved, not copied:
 * no package is ever in two groups. When none or all of them changed, there
 * is no such group.
 *
 * Packages `isSelectable` rejects appear in no group and do not count toward
 * "all changed"; a group left with no packages is dropped.
 */
export function buildPackageGroups({
  config,
  changedPackages,
  baseRef,
  isSelectable = () => true,
}: {
  config: VersionflowConfig;
  changedPackages: Set<string>;
  baseRef: string | undefined;
  isSelectable?: (packageName: string) => boolean;
}): PackageGroup[] {
  const flowByPackage = new Map<string, string>();

  for (const [flowNameValue, flowConfig] of Object.entries(
    config.releaseFlows,
  )) {
    for (const packageName of flowConfig.include.filter(isSelectable)) {
      flowByPackage.set(packageName, flowNameValue);
    }
  }

  const flowGroups: PackageGroup[] = Object.entries(config.releaseFlows)
    .map(([flowNameValue, flowConfig]) => ({
      key: flowNameValue,
      label: flowNameValue,
      packages: flowConfig.include
        .filter(isSelectable)
        .map((packageName) => ({ value: packageName })),
    }))
    .filter((group) => group.packages.length > 0);

  const changedInFlows = Array.from(changedPackages)
    .filter((packageName) => flowByPackage.has(packageName))
    .sort();

  if (
    changedInFlows.length === 0 ||
    changedInFlows.length === flowByPackage.size
  ) {
    return flowGroups;
  }

  const nameWidth = Math.max(
    ...changedInFlows.map((packageName) => packageName.length),
  );

  const changedGroup: PackageGroup = {
    key: resolveChangedGroupKey(config),
    label:
      baseRef === undefined
        ? 'Changed (uncommitted)'
        : `Changed since ${branchName(baseRef)}`,
    packages: changedInFlows.map((packageName) => ({
      value: packageName,
      name: `${packageName.padEnd(nameWidth)}  ${flowName(
        flowByPackage.get(packageName) ?? '',
      )}`,
    })),
  };

  const changedSet = new Set(changedInFlows);

  const remainingFlowGroups = flowGroups
    .map((group) => ({
      ...group,
      packages: group.packages.filter(
        (choice) => !changedSet.has(choice.value),
      ),
    }))
    .filter((group) => group.packages.length > 0);

  return [changedGroup, ...remainingFlowGroups];
}

/** A key for the changed group that is not the name of any flow. */
function resolveChangedGroupKey(config: VersionflowConfig): string {
  let key = CHANGED_GROUP_KEY;

  while (Object.hasOwn(config.releaseFlows, key)) {
    key = `_${key}`;
  }

  return key;
}
