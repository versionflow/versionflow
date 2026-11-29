import type { PackageManagerAdapter } from '../../shared/types/publish.js';

/**
 * The registry a package in `scope` (undefined for an unscoped package) would
 * be published to, per package manager config.
 * A `publishConfig.registry` in the package's own `package.json` takes
 * precedence over this and is the caller's to check.
 *
 * Each scope is asked once for the resolver's lifetime, a rejection included.
 */
export function createRegistryUrlResolver(
  adapter: PackageManagerAdapter,
): (scope: string | undefined) => Promise<string> {
  const pendingByScope = new Map<string, Promise<string>>();

  return (scope) => {
    const key = scope ?? '';
    let pending = pendingByScope.get(key);

    if (!pending) {
      pending = adapter.getConfiguredRegistryUrl(scope);
      pendingByScope.set(key, pending);
    }

    return pending;
  };
}
