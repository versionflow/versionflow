import type { VersionflowConfig } from '@versionflow/config';
import type { SameVersionBatch } from './same-version-batch.js';

/**
 * Every `sameVersionPackages` batch declared by the given flows, flattened.
 */
export function getSameVersionBatches(
  flowNames: string[],
  config: VersionflowConfig,
): SameVersionBatch[] {
  return flowNames.flatMap((flowName) =>
    (config.releaseFlows[flowName]?.sameVersionPackages ?? []).map(
      (packages, batchIndex) => ({ flowName, batchIndex, packages }),
    ),
  );
}
