import type {
  PublishPlan,
  PublishResults,
} from '../../shared/types/publish.js';
import type { GitTagResult } from '../../shared/types/git-tags.js';
import type { PackagesState } from '../../shared/types/packages-state.js';
import type { VersionflowConfig } from '@versionflow/config';
import {
  collectGitTagCandidates,
  getPrivateFlowPackages,
} from '../../domain/git-tags/index.js';
import { createGitTags } from './create-git-tags.js';

/**
 * The tagging step of `publish`: creates the local git tags the run calls
 * for (none in a dry run) and returns each tag with its outcome. Never throws
 * for a tag that cannot be created.
 */
export async function tagPublishRun({
  config,
  packagesState,
  flows,
  plan,
  results,
  dryRun,
}: {
  config: VersionflowConfig;
  packagesState: PackagesState;
  flows: string[];
  plan: PublishPlan;
  results: PublishResults | undefined;
  dryRun: boolean;
}): Promise<GitTagResult[]> {
  const candidates = collectGitTagCandidates({
    config,
    plan,
    results,
    privatePackages: getPrivateFlowPackages(flows, config, packagesState),
  });

  return createGitTags({ candidates, dryRun });
}
