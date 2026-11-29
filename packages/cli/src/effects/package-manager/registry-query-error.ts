/**
 * What an adapter's `getPublishedPackageInfo` rejects with when the registry
 * could not be asked about `packageName`; `detail` is what the package
 * manager said.
 */
export class RegistryQueryError extends Error {
  readonly packageName: string;
  readonly detail: string;

  constructor(packageName: string, detail: string) {
    super(`Failed to query published versions for "${packageName}": ${detail}`);
    this.name = 'RegistryQueryError';
    this.packageName = packageName;
    this.detail = detail;
  }
}
