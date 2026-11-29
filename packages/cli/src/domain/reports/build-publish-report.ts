import type {
  PublishReport,
  PublishReportGitTag,
  PublishReportPackage,
} from './publish-report.js';
import type { GitTagResult } from '../../shared/types/git-tags.js';
import type { PublishRun } from '../../shared/types/publish.js';
import { redactRegistryCredentials } from '../publish-plan/index.js';

/**
 * Map a publish run to the `publish --report-file` document. Pure: everything
 * it reports comes from its arguments. Without `results`, packages to publish
 * are `pending`.
 */
export function buildPublishReport(
  input: PublishRun & { dryRun: boolean },
): PublishReport {
  const { plan, results } = input;

  const published = new Set(results?.published.map((pkg) => pkg.name));
  const skipped = new Set(results?.skipped.map((pkg) => pkg.name));
  const errors = new Map(
    results?.failed.map((pkg) => [pkg.name, pkg.error]) ?? [],
  );

  const packagesToPublish = plan.packagesToPublish.map(
    (pkg): PublishReportPackage => {
      const base = {
        name: pkg.name,
        flow: pkg.flow,
        version: pkg.version,
        tag: pkg.tag,
        registry: redactRegistryCredentials(pkg.registryUrl),
      };
      const error = errors.get(pkg.name);

      if (error !== undefined) {
        return { ...base, outcome: 'failed', error };
      }
      if (published.has(pkg.name)) {
        return { ...base, outcome: 'published' };
      }
      if (skipped.has(pkg.name)) {
        return { ...base, outcome: 'skipped' };
      }
      return { ...base, outcome: 'pending' };
    },
  );

  const alreadyPublished = plan.alreadyPublished.map(
    (pkg): PublishReportPackage => ({
      name: pkg.name,
      flow: pkg.flow,
      version: pkg.version,
      outcome: 'alreadyPublished',
    }),
  );

  const hasUnfinishedPackages =
    (results?.failed.length ?? 0) > 0 || (results?.skipped.length ?? 0) > 0;
  const hasFailedGitTags =
    input.gitTags?.some((tag) => tag.outcome === 'failed') ?? false;

  return {
    dryRun: input.dryRun,
    cancelled: input.cancelled,
    branch: input.branch,
    success: !input.cancelled && !hasUnfinishedPackages && !hasFailedGitTags,
    packages: [...packagesToPublish, ...alreadyPublished],
    ...(input.gitTags === undefined
      ? {}
      : {
          gitTags: input.gitTags.map(toReportGitTag),
        }),
  };
}

function toReportGitTag(tag: GitTagResult): PublishReportGitTag {
  const identity = {
    name: tag.name,
    package: tag.package,
    flow: tag.flow,
    version: tag.version,
    commit: tag.commit,
  };

  switch (tag.outcome) {
    case 'alreadyExists':
    case 'conflict':
      return {
        ...identity,
        outcome: tag.outcome,
        existingCommit: tag.existingCommit,
      };
    case 'failed':
      return { ...identity, outcome: tag.outcome, error: tag.error };
    default:
      return { ...identity, outcome: tag.outcome };
  }
}
