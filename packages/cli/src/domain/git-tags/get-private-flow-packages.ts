import type { FlowPackageVersion } from '../../shared/types/publish.js';
import type { PackagesState } from '../../shared/types/packages-state.js';
import type { VersionflowConfig } from '@versionflow/config';

/**
 * The `private: true` packages the given flows include, each with its flow
 * and current version.
 */
export function getPrivateFlowPackages(
  flows: string[],
  config: VersionflowConfig,
  packagesState: PackagesState,
): FlowPackageVersion[] {
  return flows.flatMap((flow) =>
    (config.releaseFlows[flow]?.include ?? []).flatMap((name) => {
      const pkgState = packagesState[name];

      return pkgState?.packageJson.private
        ? [{ flow, name, version: pkgState.packageJson.version }]
        : [];
    }),
  );
}
