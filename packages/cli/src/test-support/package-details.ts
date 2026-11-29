import type { PackageJSON } from '@manypkg/tools';
import type { PackagesState } from '../shared/types/packages-state.js';

/**
 * One package's entry in a `PackagesState`: no dependencies, no dependents and
 * the directory `/repo/packages/<name>`, unless `overrides` says otherwise.
 * `overrides.packageJson` adds fields to the name and version.
 */
export function packageDetails(
  name: string,
  version: string,
  overrides: {
    packageJson?: Partial<PackageJSON>;
    dependencies?: PackagesState[string]['dependencies'];
    dependents?: string[];
    absoluteDirPath?: string;
  } = {},
): PackagesState[string] {
  return {
    dependencies: {},
    absoluteDirPath: `/repo/packages/${name}`,
    ...overrides,
    packageJson: { name, version, ...overrides.packageJson },
  };
}
