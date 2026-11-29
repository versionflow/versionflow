import { getConfigAbsolutePath } from '@versionflow/config';

import type { PackagesState } from '../../shared/types/packages-state.js';
import type { ValidationProblemGroup } from '../../shared/types/validation-problem-group.js';
import { compareCodePoints } from '../../domain/ordering/index.js';
import { validateFlowPackagesExist } from '../../domain/flows/index.js';
import { formatConfigNotFound } from '../../domain/formatting/index.js';
import { loadConfig } from '../../effects/config/index.js';
import {
  listChangesetsForFlow,
  readAndValidateChangesets,
} from '../../workflows/read-changesets/index.js';
import path from 'node:path';
import { getWorkspaceRoot } from '../../effects/process/index.js';
import { readWorkspacePackages } from '../../effects/workspace/index.js';
import { VALIDATING_CHANGESET_ACTIVITY } from '../../shared/constants/validating-changeset-activity.js';

type ValidateResult = {
  /** Only groups with at least one problem. Empty when everything is valid. */
  problemGroups: ValidationProblemGroup[];
  /** Changeset files checked. Zero when the config itself was invalid. */
  changesetCount: number;
  /** Release flows whose changesets were checked. */
  flowCount: number;
};

/**
 * Check the config, the flow-state files, that every package each flow
 * includes is in the workspace, and every changeset in every flow directory.
 * Never exits the process, never reads git and never writes: every problem
 * comes back as data. The flow packages and the changesets are only checked
 * once the config resolves, since their checks depend on it.
 *
 * Rejects with the workspace read's error when the workspace cannot be read
 * and no other problem was found; otherwise that error is reported on each
 * changeset that passes the schema.
 */
export async function runValidate(): Promise<ValidateResult> {
  const workspaceRoot = getWorkspaceRoot();
  const configAbsolutePath = getConfigAbsolutePath(workspaceRoot);
  const loaded = await loadConfig(workspaceRoot);

  if ('configNotFound' in loaded) {
    return {
      problemGroups: [
        {
          fileAbsolutePath: configAbsolutePath,
          activity: 'resolving config',
          problems: [
            {
              message: formatConfigNotFound(configAbsolutePath, workspaceRoot),
            },
          ],
        },
      ],
      changesetCount: 0,
      flowCount: 0,
    };
  }

  if ('problems' in loaded) {
    const flowStateGroups = Object.entries(loaded.problems.flowStates)
      .sort(([left], [right]) => compareCodePoints(left, right))
      .map(
        ([fileAbsolutePath, problems]): ValidationProblemGroup => ({
          fileAbsolutePath,
          activity: 'resolving release flow state',
          problems,
        }),
      );

    const configGroup: ValidationProblemGroup = {
      fileAbsolutePath: configAbsolutePath,
      activity: 'resolving config',
      problems: loaded.problems.config,
    };

    return {
      problemGroups: [configGroup, ...flowStateGroups].filter(
        (group) => group.problems.length > 0,
      ),
      changesetCount: 0,
      flowCount: 0,
    };
  }

  const { config } = loaded;

  const flows = Object.keys(config.releaseFlows);
  const configDirectory = path.dirname(configAbsolutePath);
  const problemGroups: ValidationProblemGroup[] = [];
  let changesetCount = 0;

  // The one workspace read, before any changeset. A failure is kept rather
  // than thrown: each changeset that passes the schema reports it, and the
  // run rejects with it only when nothing else is reported.
  const workspaceRead = await readWorkspacePackages(workspaceRoot).then(
    (packagesState): { packagesState: PackagesState } => ({ packagesState }),
    (error: unknown): { error: Error } => {
      if (error instanceof Error) return { error };
      throw error;
    },
  );
  const readPackages = (): Promise<PackagesState> =>
    'packagesState' in workspaceRead
      ? Promise.resolve(workspaceRead.packagesState)
      : Promise.reject(workspaceRead.error);

  if ('packagesState' in workspaceRead) {
    const flowPackagesGroup = validateFlowPackagesExist(
      flows,
      config,
      workspaceRead.packagesState,
      workspaceRoot,
    );
    if (flowPackagesGroup !== undefined) problemGroups.push(flowPackagesGroup);
  }

  for (const flow of flows) {
    const changesetAbsolutePaths = (await listChangesetsForFlow(flow)).map(
      (fileName) => path.join(configDirectory, flow, fileName),
    );

    changesetCount += changesetAbsolutePaths.length;

    const { validationErrorsByFile } = await readAndValidateChangesets(
      config,
      readPackages,
      changesetAbsolutePaths,
    );

    for (const changesetAbsolutePath of changesetAbsolutePaths) {
      const problems = validationErrorsByFile[changesetAbsolutePath] ?? [];

      if (problems.length > 0) {
        problemGroups.push({
          fileAbsolutePath: changesetAbsolutePath,
          activity: VALIDATING_CHANGESET_ACTIVITY,
          problems,
        });
      }
    }
  }

  if ('error' in workspaceRead && problemGroups.length === 0) {
    throw workspaceRead.error;
  }

  return { problemGroups, changesetCount, flowCount: flows.length };
}
