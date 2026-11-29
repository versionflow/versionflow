import type {
  FlowPackageVersion,
  PublishPlan,
  PublishResults,
} from '../../shared/types/publish.js';
import type { GitTagCandidate } from '../../shared/types/git-tags.js';
import type { VersionflowConfig } from '@versionflow/config';

/**
 * The package versions a publish run should have git tags for, in order:
 * what it published, then what was already on the registry, then the private
 * packages. Without `results` — a dry run, or nothing to publish — the
 * packages the plan would publish stand in for the published ones. Packages
 * that failed or were skipped get no tag. Flows with `gitTags: false` are left
 * out entirely.
 */
export function collectGitTagCandidates({
  config,
  plan,
  results,
  privatePackages,
}: {
  config: VersionflowConfig;
  plan: PublishPlan;
  results: PublishResults | undefined;
  privatePackages: FlowPackageVersion[];
}): GitTagCandidate[] {
  const published = results?.published ?? plan.packagesToPublish;

  const candidates: GitTagCandidate[] = [
    ...published.map((pkg) => ({
      flow: pkg.flow,
      packageName: pkg.name,
      version: pkg.version,
      reason: 'published' as const,
    })),
    ...[...plan.alreadyPublished, ...privatePackages].map((pkg) => ({
      flow: pkg.flow,
      packageName: pkg.name,
      version: pkg.version,
      reason: 'catchUp' as const,
    })),
  ];

  return candidates.filter(
    (candidate) => config.releaseFlows[candidate.flow]?.gitTags !== false,
  );
}
