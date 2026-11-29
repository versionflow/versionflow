import type { CommonProblem, VersionflowConfig } from '@versionflow/config';

import type { PackagesState } from '../../shared/types/packages-state.js';
import type { ValidationProblemGroup } from '../../shared/types/validation-problem-group.js';
import { getConfigAbsolutePath } from '@versionflow/config';
import { pkgName } from '../formatting/index.js';

/**
 * Reports every package a flow's `include` names that the workspace does not
 * have.
 *
 * @param flowNames The flows to check, in the order their problems are listed
 * @returns One group holding one problem per missing `include` entry, in flow
 * order and then index order, or undefined when every entry exists
 */
export function validateFlowPackagesExist(
  flowNames: string[],
  config: VersionflowConfig,
  packagesState: PackagesState,
  workspaceRoot: string,
): ValidationProblemGroup | undefined {
  const problems: CommonProblem[] = flowNames.flatMap((flowName) =>
    (config.releaseFlows[flowName]?.include ?? []).flatMap(
      (packageName, index): CommonProblem[] =>
        packagesState[packageName]
          ? []
          : [
              {
                message: `Package "${pkgName(packageName)}" does not exist in the workspace.`,
                location: {
                  kind: 'json',
                  value: `releaseFlows.${flowName}.include.${String(index)}`,
                },
              },
            ],
    ),
  );

  if (problems.length === 0) return undefined;

  return {
    fileAbsolutePath: getConfigAbsolutePath(workspaceRoot),
    activity: 'checking release flow packages',
    problems,
  };
}
