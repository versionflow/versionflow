import { registryUrl } from './registry-url.js';

export type PackageMetadata = {
  'dist-tags': Record<string, string>;
  versions: Record<string, unknown>;
};

/**
 * Fetch a package's metadata straight from the run's Verdaccio instance:
 * proof that a publish actually reached the registry
 */
export async function fetchPackageMetadata(
  packageName: string,
): Promise<PackageMetadata> {
  const response = await fetch(
    new URL(`/${packageName.replace('/', '%2f')}`, registryUrl()),
  );

  // A 404 response means the package wasn't published yet
  if (response.status === 404) {
    return { 'dist-tags': {}, versions: {} };
  }

  if (!response.ok) {
    throw new Error(
      `Registry returned ${String(response.status)} ${response.statusText} for "${packageName}"`,
    );
  }

  return (await response.json()) as PackageMetadata;
}
