import type {
  CommonProblem,
  ReleaseFlow,
  VersionflowConfig,
} from '@versionflow/config';

import {
  branchName,
  commandName,
  flowName,
  indent,
} from '../formatting/index.js';

/**
 * Validate that the current git branch is valid for all selected release flows.
 *
 * For stable flows, the current branch must match the `releaseBranch`.
 * For prerelease flows, the current branch must match the `stableReleaseBranch`
 * or one of the branches in `prereleaseStages[].releaseBranch`.
 *
 * @param currentBranch The current git branch name
 * @param flows Array of selected flow names
 * @param config The resolved versionflow config
 * @param command The CLI subcommand being run (e.g. `version`, `publish`), named in the error message
 * @param branchOption The flag that named the branch (`status --branch`), when it is not the current one
 * @returns The problem to report, naming each flow the branch is not valid for
 *   with its allowed branches, or undefined when the branch is valid for all
 * @throws When a name in `flows` is not a flow of `config`
 */
export function validateBranchForFlows(
  currentBranch: string,
  flows: string[],
  config: VersionflowConfig,
  command: 'version' | 'status' | 'publish',
  branchOption?: string,
): CommonProblem | undefined {
  // Check if current branch is valid for all selected flows
  const invalidFlows = flows.filter((flowNameValue) => {
    const flow = config.releaseFlows[flowNameValue];
    if (!flow) {
      throw new Error(`Flow "${flowNameValue}" not found in config`);
    }
    const allowedBranches = getFlowAllowedBranches(flow);
    return !allowedBranches.includes(currentBranch);
  });

  if (invalidFlows.length > 0) {
    const flowDetails = invalidFlows
      .map((flowNameValue) => {
        const flow = config.releaseFlows[flowNameValue];
        if (!flow) {
          throw new Error(`Flow "${flowNameValue}" not found in config`);
        }
        const allowed = getFlowAllowedBranches(flow);
        return indent(
          1,
          `Flow "${flowName(flowNameValue)}": allowed branch(es): ${allowed.map((branch) => branchName(branch)).join(', ')}`,
        );
      })
      .join('\n');

    const header =
      branchOption === undefined
        ? `Cannot run "${commandName(command)}" command from branch "${branchName(currentBranch)}". `
        : `Cannot run "${commandName(command)}" command for branch "${branchName(currentBranch)}" given by ${branchOption}. `;
    const hint =
      branchOption === undefined
        ? `Please switch to a valid branch for the selected flow(s) and retry.`
        : `Pass a valid branch for the selected flow(s) to ${branchOption} and retry.`;

    return {
      message: `${header}\n${flowDetails}\n\n${hint}`,
    };
  }

  return undefined;
}

/**
 * Get the allowed release branches for a release flow.
 *
 * @param flow A release flow from the config
 * @returns Array of allowed branch names for this flow
 */
function getFlowAllowedBranches(flow: ReleaseFlow): string[] {
  if (flow.type === 'stable') {
    return [flow.releaseBranch];
  }

  // For prerelease flows, the stable branch and every stage branch
  return [
    flow.stableReleaseBranch,
    ...Object.values(flow.prereleaseStages).map((stage) => stage.releaseBranch),
  ];
}
