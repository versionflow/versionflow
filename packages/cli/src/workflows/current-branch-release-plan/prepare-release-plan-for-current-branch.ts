import type {
  ChangesetReleasePlan,
  PackageBumps,
  ReleasePlan,
} from '../../shared/types/release.js';

import type {
  CommonProblem,
  FlowState,
  VersionflowConfig,
} from '@versionflow/config';
import { readWorkspacePackages } from '../../effects/workspace/index.js';
import { getWorkspaceRoot } from '../../effects/process/index.js';
import { STATUS_OPTION } from '../../shared/constants/status-option.js';
import {
  prepareReleasePlan,
  validateSameVersionBatches,
} from '../../domain/release-plan/index.js';
import { getChangesetsReleasePlan } from './get-changesets-release-plan.js';
import { readCurrentBranch } from '../../effects/git/index.js';
import {
  validateBranchForFlows,
  validateFlowPackagesExist,
  validateFlowsList,
} from '../../domain/flows/index.js';
import type { ValidationProblemGroup } from '../../shared/types/validation-problem-group.js';
import type { PackagesState } from '../../shared/types/packages-state.js';

type CurrentBranchReleasePlan = {
  flows: string[];
  currentBranch: string;
  packagesState: PackagesState;
  releasePlan: ReleasePlan;
  changesetsReleasePlan: ChangesetReleasePlan;
  packageBumps: PackageBumps;
};

/**
 * Checks the selected flows, the branch, that the flows' packages exist, the
 * same-version batches and the changesets, in that order, then builds the
 * release plan for the branch. Returns the plan with the flows, branch and
 * workspace packages it was built from, or the first failed check's problem
 * or problem groups. Writes nothing to disk.
 *
 * @param config The loaded config
 * @param flowStates The loaded flow states, keyed by flow name
 * @param selectedFlows The `--flows` option; all configured flows when omitted
 * @param commandName The command being run, named in the wrong-branch error
 * @param branchOverride Plan as if on this branch instead of the current one
 * (`status --branch`). Git is then not asked for the current branch at all.
 */
export async function prepareReleasePlanForCurrentBranch(
  config: VersionflowConfig,
  flowStates: Record<string, FlowState>,
  selectedFlows: string[] | undefined,
  commandName: 'version' | 'status',
  branchOverride?: string,
): Promise<
  | CurrentBranchReleasePlan
  | { problem: CommonProblem }
  | { problemGroups: ValidationProblemGroup[] }
> {
  const flows = selectedFlows?.length
    ? selectedFlows
    : Object.keys(config.releaseFlows);
  const flowsProblem = validateFlowsList(flows, config);
  if (flowsProblem !== undefined) return { problem: flowsProblem };

  // Verify that the command runs on correct branches for the selected flows
  let currentBranch = branchOverride;
  if (currentBranch === undefined) {
    const current = await readCurrentBranch({ blockTimeout: false });
    if ('problem' in current) return { problem: current.problem };
    currentBranch = current.branch;
  }
  const branchProblem = validateBranchForFlows(
    currentBranch,
    flows,
    config,
    commandName,
    branchOverride === undefined ? undefined : STATUS_OPTION.branch,
  );
  if (branchProblem !== undefined) return { problem: branchProblem };

  // The one workspace read on this path; everything after uses this value.
  const packagesState = await readWorkspacePackages(getWorkspaceRoot());

  // Every package the selected flows include must be in the workspace. Config
  // validation keeps batch members in `include`, so this also covers them.
  const flowPackagesGroup = validateFlowPackagesExist(
    flows,
    config,
    packagesState,
    getWorkspaceRoot(),
  );
  if (flowPackagesGroup !== undefined) {
    return { problemGroups: [flowPackagesGroup] };
  }

  // Verify that the packages in sameVersionPackages batches are on the same version before proceeding
  const sameVersionGroup = validateSameVersionBatches(
    flows,
    config,
    packagesState,
    getWorkspaceRoot(),
  );
  if (sameVersionGroup !== undefined) {
    return { problemGroups: [sameVersionGroup] };
  }

  const changesets = await getChangesetsReleasePlan(
    config,
    flowStates,
    packagesState,
    flows,
    currentBranch,
  );
  if ('problemGroups' in changesets) return changesets;

  const prepared = prepareReleasePlan(
    config,
    flowStates,
    packagesState,
    changesets.changesetsReleasePlan,
  );

  return { flows, currentBranch, packagesState, ...prepared };
}
