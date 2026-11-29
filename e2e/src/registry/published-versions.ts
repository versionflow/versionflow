import { fetchPackageMetadata } from './fetch-package-metadata.js';

/** The versions of a package the run's registry holds; none if unpublished. */
export async function publishedVersions(
  packageName: string,
): Promise<string[]> {
  return Object.keys((await fetchPackageMetadata(packageName)).versions);
}
