import type { PackagesState } from '../../shared/types/packages-state.js';

/**
 * Order the given package names so that a package always comes after the
 * packages (within the same set) it depends on. Dependencies outside the set
 * are ignored. A cycle is returned as the name of the package where it
 * closes.
 */
export function sortPackagesByDependencies(
  packageNames: string[],
  packagesState: PackagesState,
): { sorted: string[] } | { cycleAt: string } {
  const inSet = new Set(packageNames);
  const sorted: string[] = [];
  const visited = new Set<string>();
  const inProgress = new Set<string>();

  /** The package where a cycle closes, or undefined when there is none. */
  function visit(name: string): string | undefined {
    if (visited.has(name)) {
      return undefined;
    }
    if (inProgress.has(name)) {
      return name;
    }

    inProgress.add(name);

    const pkgState = packagesState[name];
    if (pkgState) {
      for (const depName of Object.keys(pkgState.dependencies)) {
        if (inSet.has(depName)) {
          const cycleAt = visit(depName);
          if (cycleAt !== undefined) {
            return cycleAt;
          }
        }
      }
    }

    inProgress.delete(name);
    visited.add(name);
    sorted.push(name);
    return undefined;
  }

  for (const name of packageNames) {
    const cycleAt = visit(name);
    if (cycleAt !== undefined) {
      return { cycleAt };
    }
  }

  return { sorted };
}
