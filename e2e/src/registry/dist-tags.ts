import { fetchPackageMetadata } from './fetch-package-metadata.js';

/** The dist-tags of a package on the run's registry; none if unpublished. */
export async function distTags(
  packageName: string,
): Promise<Record<string, string>> {
  return (await fetchPackageMetadata(packageName))['dist-tags'];
}
