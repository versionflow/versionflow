import type { Changeset } from '../../shared/types/changeset.js';
import type { ChangesetReleasePlan } from '../../shared/types/release.js';
import type { PackagesState } from '../../shared/types/packages-state.js';
import type {
  CommonProblem,
  FlowState,
  VersionflowConfig,
} from '@versionflow/config';
import type { ValidationProblemGroup } from '../../shared/types/validation-problem-group.js';
import { getFlowChangesetsDirectory } from '../../domain/changesets/index.js';
import {
  listChangesetsForFlow,
  readAndValidateChangesets,
} from '../read-changesets/index.js';
import path from 'node:path';
import { resolveReleaseStageForBranch } from '../../domain/flows/index.js';
import { getWorkspaceRoot } from '../../effects/process/index.js';
import { VALIDATING_CHANGESET_ACTIVITY } from '../../shared/constants/validating-changeset-activity.js';

/**
 * Read and validate the unreleased changesets of every flow.
 *
 * @returns The changesets per flow, or one problem group per invalid
 * changeset, in flow order and then file-name order, once every flow is read
 */
export async function getChangesetsReleasePlan(
  config: VersionflowConfig,
  flowStates: Record<string, FlowState>,
  packagesState: PackagesState,
  flows: string[],
  currentBranch: string,
): Promise<
  | { changesetsReleasePlan: ChangesetReleasePlan }
  | { problemGroups: ValidationProblemGroup[] }
> {
  const changesetsByFlow = Object.create(null) as ChangesetReleasePlan;

  const validationErrorsByFile: Record<string, CommonProblem[]> = {};
  const workspaceRoot = getWorkspaceRoot();
  const readPackages = () => Promise.resolve(packagesState);

  for (const flow of flows) {
    const flowState = flowStates[flow];
    const flowConfig = config.releaseFlows[flow];

    if (!flowConfig) {
      throw new Error(
        'No flow config found while resolving unreleased changesets for flow: ' +
          flow +
          '. This is likely a bug in VersionFlow. Please report it to the maintainers.',
      );
    }

    const changesetsForFlow: Changeset[] = [];

    const { releaseStage, prereleaseTag } = resolveReleaseStageForBranch(
      flow,
      flowConfig,
      currentBranch,
    );

    const allFlowChangesetFiles: string[] = await listChangesetsForFlow(flow);

    const releasedChangesets =
      flowState?.stages?.[releaseStage]?.releasedChangesets || [];

    // When doing a stable release, all changesets get included; for a prerelease
    // stage, only changesets not already released in that stage.
    const unreleasedFlowChangesetFiles =
      releaseStage === 'stable'
        ? allFlowChangesetFiles
        : allFlowChangesetFiles.filter(
            (file) => !releasedChangesets.includes(file),
          );

    const changesetAbsolutePaths = unreleasedFlowChangesetFiles.map(
      (fileName) =>
        path.join(getFlowChangesetsDirectory(workspaceRoot, flow), fileName),
    );

    const { changesets, validationErrorsByFile: newValidationErrorsByFile } =
      await readAndValidateChangesets(
        config,
        readPackages,
        changesetAbsolutePaths,
      );

    changesetsForFlow.push(...changesets);
    Object.entries(newValidationErrorsByFile).forEach(([file, errors]) => {
      if (!validationErrorsByFile[file]) {
        validationErrorsByFile[file] = [];
      }
      validationErrorsByFile[file].push(...errors);
    });

    changesetsByFlow[flow] = {
      prereleaseTag,
      releaseStage,
      changesets: changesetsForFlow,
    };
  }

  const problemGroups: ValidationProblemGroup[] = [];

  for (const [changesetAbsolutePath, problems] of Object.entries(
    validationErrorsByFile,
  )) {
    if (problems.length === 0) {
      continue;
    }

    problemGroups.push({
      fileAbsolutePath: changesetAbsolutePath,
      activity: VALIDATING_CHANGESET_ACTIVITY,
      problems,
    });
  }

  if (problemGroups.length > 0) {
    return { problemGroups };
  }

  return { changesetsReleasePlan: changesetsByFlow };
}
