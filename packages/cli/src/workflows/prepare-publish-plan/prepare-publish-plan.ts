import type {
  LatestTagRegression,
  PackageManagerAdapter,
  PublishPlan,
  PublishPlanProblem,
} from '../../shared/types/publish.js';
import type { PackagesState } from '../../shared/types/packages-state.js';
import { LATEST_DIST_TAG } from '../../shared/constants/latest-dist-tag.js';
import type { VersionflowConfig } from '@versionflow/config';
import {
  getPackageScope,
  isLatestTagRegression,
  normalizeRegistryUrl,
  sortPackagesByDependencies,
} from '../../domain/publish-plan/index.js';
import { resolveReleaseStageForBranch } from '../../domain/flows/index.js';
import { createRegistryUrlResolver } from '../../effects/package-manager/index.js';

/**
 * Build the publish plan for the given flows on the current branch. Packages are
 * included when they are non-private and their current package.json version is
 * not already on the registry. Idempotent: re-running skips published versions.
 *
 * The tag is the prerelease stage's tag, else the stable flow's `distTag`, else
 * `latest`. Planning refuses — before anything is published, dry run included —
 * to put `latest` on a version lower than the registry's `latest`: that is a
 * maintenance branch released without its own `distTag`, and every offending
 * package is returned together in one problem.
 *
 * Packages to publish come out in publish order — dependencies before
 * dependents, across all flows — so a dependency cycle is returned as a
 * problem, and a dry run fails wherever the real run would. The `latest`
 * problem is checked first, so it wins when both occur.
 *
 * Rejects only on unexpected failures: a registry query that fails, or a
 * flow or package missing from the inputs (a bug).
 */
export async function preparePublishPlan(
  config: VersionflowConfig,
  packagesState: PackagesState,
  flows: string[],
  currentBranch: string,
  adapter: PackageManagerAdapter,
): Promise<{ plan: PublishPlan } | { problem: PublishPlanProblem }> {
  const resolveRegistryUrl = createRegistryUrlResolver(adapter);

  const packagesToPublish: PublishPlan['packagesToPublish'] = [];
  const alreadyPublished: PublishPlan['alreadyPublished'] = [];
  const neverPublished: string[] = [];
  const latestTagRegressions: LatestTagRegression[] = [];

  for (const flow of flows) {
    const flowConfig = config.releaseFlows[flow];

    if (!flowConfig) {
      throw new Error(
        'No flow config found while preparing the publish plan for flow: ' +
          flow +
          '. This is likely a bug in VersionFlow. Please report it to the maintainers.',
      );
    }

    const { prereleaseTag } = resolveReleaseStageForBranch(
      flow,
      flowConfig,
      currentBranch,
    );
    const stableDistTag =
      flowConfig.type === 'stable' ? flowConfig.distTag : undefined;
    const tag = prereleaseTag ?? stableDistTag ?? LATEST_DIST_TAG;

    for (const pkgName of flowConfig.include) {
      const pkgState = packagesState[pkgName];

      if (!pkgState) {
        throw new Error(
          `Package ${pkgName} in flow "${flow}" does not exist in the packages state. This is likely a bug in VersionFlow. Please report it to the maintainers.`,
        );
      }

      if (pkgState.packageJson.private) {
        continue;
      }

      const version = pkgState.packageJson.version;

      const published = await adapter.getPublishedPackageInfo(pkgName);

      if (published.versions.includes(version)) {
        alreadyPublished.push({ flow, name: pkgName, version });
        continue;
      }

      const registryLatest = published.distTags[LATEST_DIST_TAG];

      if (
        registryLatest !== undefined &&
        isLatestTagRegression({ tag, version, registryLatest })
      ) {
        latestTagRegressions.push({
          flow,
          name: pkgName,
          version,
          registryLatest,
        });
        continue;
      }

      if (published.versions.length === 0) {
        neverPublished.push(pkgName);
      }

      packagesToPublish.push({
        flow,
        name: pkgName,
        absoluteDirPath: pkgState.absoluteDirPath,
        version,
        tag,
        registryUrl: normalizeRegistryUrl(
          pkgState.packageJson.publishConfig?.registry ??
            (await resolveRegistryUrl(getPackageScope(pkgName))),
        ),
      });
    }
  }

  if (latestTagRegressions.length > 0) {
    return {
      problem: {
        kind: 'latest-tag-regression',
        regressions: latestTagRegressions,
      },
    };
  }

  const byName = new Map(packagesToPublish.map((pkg) => [pkg.name, pkg]));
  const ordered = sortPackagesByDependencies(
    packagesToPublish.map((pkg) => pkg.name),
    packagesState,
  );

  if ('cycleAt' in ordered) {
    return {
      problem: { kind: 'dependency-cycle', packageName: ordered.cycleAt },
    };
  }

  return {
    plan: {
      packagesToPublish: ordered.sorted.flatMap(
        (name) => byName.get(name) ?? [],
      ),
      alreadyPublished,
      neverPublished,
    },
  };
}
