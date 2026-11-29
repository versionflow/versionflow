import type { VersionflowConfig } from '@versionflow/config';
import type { PackagesState } from '../../shared/types/packages-state.js';
import type {
  PublishPlan,
  PublishPlanProblem,
} from '../../shared/types/publish.js';
import { sortPackagesByDependencies } from '../publish-plan/index.js';

/**
 * Build the publish plan for a snapshot: every given package at the snapshot
 * version, dependencies before dependents. Nothing is checked against the
 * registry, so `alreadyPublished` is always empty. A dependency cycle is
 * returned as a problem.
 */
export function prepareSnapshotPublishPlan(input: {
  packageNames: string[];
  config: VersionflowConfig;
  packagesState: PackagesState;
  snapshotVersion: string;
  registryUrl: string;
  tag: string;
}): { plan: PublishPlan } | { problem: PublishPlanProblem } {
  const {
    packageNames,
    config,
    packagesState,
    snapshotVersion,
    registryUrl,
    tag,
  } = input;

  const flowByPackageName = new Map<string, string>();
  for (const [flow, flowConfig] of Object.entries(config.releaseFlows)) {
    for (const packageName of flowConfig.include) {
      flowByPackageName.set(packageName, flow);
    }
  }

  const ordered = sortPackagesByDependencies(packageNames, packagesState);

  if ('cycleAt' in ordered) {
    return {
      problem: { kind: 'dependency-cycle', packageName: ordered.cycleAt },
    };
  }

  const packagesToPublish = ordered.sorted.map((name) => {
    const flow = flowByPackageName.get(name);
    const pkgState = packagesState[name];

    if (flow === undefined || !pkgState) {
      throw new Error(
        `Package ${name} is missing from the config or the packages state while preparing the snapshot publish plan. This is likely a bug in VersionFlow. Please report it to the maintainers.`,
      );
    }

    return {
      flow,
      name,
      absoluteDirPath: pkgState.absoluteDirPath,
      version: snapshotVersion,
      tag,
      registryUrl,
    };
  });

  return { plan: { packagesToPublish, alreadyPublished: [] } };
}
