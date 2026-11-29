import type { ChangesetReleasePlan } from '../../shared/types/release.js';
import type { FlowState, VersionflowConfig } from '@versionflow/config';
import path from 'node:path';

export function getUpdatedFlowStatesForRelease(
  changesetsReleasePlan: ChangesetReleasePlan,
  flowStates: Record<string, FlowState>,
  releaseFlows: VersionflowConfig['releaseFlows'],
): Record<string, FlowState> {
  // Deep clone to avoid mutating original flow states
  const updatedFlowStates = structuredClone(flowStates);

  for (const [flowName, flowReleasePlan] of Object.entries(
    changesetsReleasePlan,
  )) {
    // Only prerelease flows have state worth keeping; stable flows have no
    // state file at all.
    if (releaseFlows[flowName]?.type !== 'prerelease') {
      continue;
    }

    const updatedFlowState: FlowState = Object.hasOwn(
      updatedFlowStates,
      flowName,
    )
      ? (updatedFlowStates[flowName] ?? {})
      : {};

    if (flowReleasePlan.prereleaseTag) {
      const stages = updatedFlowState.stages ?? {};
      const releaseStage = flowReleasePlan.releaseStage;
      const stageState = Object.hasOwn(stages, releaseStage)
        ? stages[releaseStage]
        : undefined;
      const releasedChangesets = stageState?.releasedChangesets ?? [];

      for (const changeset of flowReleasePlan.changesets) {
        const changesetFileName = path.basename(changeset.absoluteFilePath);
        if (!releasedChangesets.includes(changesetFileName)) {
          releasedChangesets.push(changesetFileName);
        }
      }

      stages[releaseStage] = { ...stageState, releasedChangesets };
      updatedFlowState.stages = stages;
    } else {
      updatedFlowState.stages = {};
    }

    updatedFlowStates[flowName] = updatedFlowState;
  }

  return updatedFlowStates;
}
