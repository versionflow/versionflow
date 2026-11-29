import type { CommonProblem, VersionflowConfig } from '@versionflow/config';
import { flowName } from '../formatting/index.js';

export function validateFlowsList(
  flows: string[],
  config: VersionflowConfig,
): CommonProblem | undefined {
  const invalidFlows = flows.filter(
    (flow) => !Object.hasOwn(config.releaseFlows, flow),
  );

  if (invalidFlows.length > 0) {
    return {
      message: `Invalid flows option. The following flow(s) are not defined in VersionFlow config: ${invalidFlows
        .map((flow) => `"${flowName(flow)}"`)
        .join(', ')}`,
    };
  }

  return undefined;
}
