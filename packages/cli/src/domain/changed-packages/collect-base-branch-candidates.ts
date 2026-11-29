import type { VersionflowConfig } from '@versionflow/config';

/**
 * Candidate refs to compare the working branch against: the release branches
 * the config names and nothing else, in tie-break order:
 * every local ref first, then every remote-tracking one, each in the order the
 * config declares its flows.
 */
export function collectBaseBranchCandidates({
  config,
  currentBranch,
  remotes,
}: {
  config: VersionflowConfig;
  currentBranch: string | undefined;
  remotes: string[];
}): string[] {
  const branchNames: string[] = [];

  for (const flowConfig of Object.values(config.releaseFlows)) {
    if (flowConfig.type === 'stable') {
      branchNames.push(flowConfig.releaseBranch);
      continue;
    }

    branchNames.push(flowConfig.stableReleaseBranch);

    for (const stage of Object.values(flowConfig.prereleaseStages)) {
      branchNames.push(stage.releaseBranch);
    }
  }

  const localCandidates: string[] = [];
  const remoteCandidates: string[] = [];
  const seen = new Set<string>();

  const add = (target: string[], refName: string) => {
    if (seen.has(refName)) {
      return;
    }

    seen.add(refName);
    target.push(refName);
  };

  for (const branchName of branchNames) {
    // A branch cannot be its own base — comparing it against itself reports
    // nothing. Its remote-tracking counterpart stays a candidate, so unpushed
    // commits on a release branch are still visible. With no current branch
    // (an unborn HEAD, or detached) there is nothing to exclude.
    if (currentBranch === undefined || branchName !== currentBranch) {
      add(localCandidates, branchName);
    }

    for (const remote of remotes) {
      add(remoteCandidates, `${remote}/${branchName}`);
    }
  }

  return [...localCandidates, ...remoteCandidates];
}
