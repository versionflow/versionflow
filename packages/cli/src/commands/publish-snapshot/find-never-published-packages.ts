import type {
  PackageManagerAdapter,
  PublishPlan,
} from '../../shared/types/publish.js';
import { getPackageScope } from '../../domain/publish-plan/index.js';

/**
 * The packages of a snapshot plan that the snapshot registry has never seen,
 * asked of the registry each package is planned for. A package whose query
 * fails is left out. Never rejects.
 */
export async function findNeverPublishedPackages(
  plan: PublishPlan,
  adapter: PackageManagerAdapter,
): Promise<string[]> {
  const neverPublished: string[] = [];

  for (const pkg of plan.packagesToPublish) {
    try {
      const published = await adapter.getPublishedPackageInfo(pkg.name, {
        url: pkg.registryUrl,
        scope: getPackageScope(pkg.name),
      });

      if (published.versions.length === 0) {
        neverPublished.push(pkg.name);
      }
    } catch {
      // No answer, no warning.
    }
  }

  return neverPublished;
}
