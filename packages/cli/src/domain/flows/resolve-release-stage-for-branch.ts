import type { ReleaseFlow } from '@versionflow/config';

type ResolvedReleaseStage = {
  releaseStage: string;
  prereleaseTag?: string;
};

/**
 * Resolve which release stage (and prerelease dist-tag, if any) a flow is in for
 * the given branch. Stable flows are always the "stable" stage. Prerelease flows
 * are "stable" on their stableReleaseBranch, otherwise the stage whose
 * releaseBranch matches. Throws when the branch is neither.
 */
export function resolveReleaseStageForBranch(
  flowName: string,
  flowConfig: ReleaseFlow,
  currentBranch: string,
): ResolvedReleaseStage {
  if (flowConfig.type === 'stable') {
    return { releaseStage: 'stable' };
  }

  if (flowConfig.stableReleaseBranch === currentBranch) {
    return { releaseStage: 'stable' };
  }

  const stageEntry = Object.entries(flowConfig.prereleaseStages).find(
    ([, stageConfig]) => stageConfig.releaseBranch === currentBranch,
  );

  if (!stageEntry) {
    throw new Error(
      'Current branch ' +
        currentBranch +
        ' does not match any stage branch in flow ' +
        flowName +
        '. This is likely a bug in VersionFlow. Please report it to the maintainers.',
    );
  }

  const [stageName, stageConfig] = stageEntry;
  return { releaseStage: stageName, prereleaseTag: stageConfig.tag };
}
