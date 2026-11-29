import type { VersionflowConfig } from '@versionflow/config';

/** The name of the single flow `init --yes` writes. */
const DEFAULT_RELEASE_FLOW_NAME = 'default';

/**
 * A config with one stable flow that releases every given package from
 * `releaseBranch`.
 */
export function buildDefaultConfig(
  packageNames: string[],
  releaseBranch: string,
): VersionflowConfig {
  return {
    releaseFlows: {
      [DEFAULT_RELEASE_FLOW_NAME]: {
        type: 'stable',
        releaseBranch,
        include: [...packageNames].sort(),
      },
    },
  };
}
