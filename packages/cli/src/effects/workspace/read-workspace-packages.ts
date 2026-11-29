import type {
  DependencyDetails,
  DependencyType,
  PackagesState,
} from '../../shared/types/packages-state.js';

import { getPackages } from '@manypkg/get-packages';

/**
 * The `package.json` dependency fields and the edge type each one produces,
 * in the order edges are recorded.
 */
const DEPENDENCY_FIELD_TYPES = [
  ['dependencies', 'prod'],
  ['devDependencies', 'dev'],
  ['peerDependencies', 'peer'],
  ['optionalDependencies', 'optional'],
] as const satisfies readonly (readonly [string, DependencyType])[];

/**
 * Reads every workspace package under `workspaceRoot` on each call; never
 * caches. Rejects with `@manypkg/get-packages`' own error (for example a
 * `package.json` without a name).
 */
export async function readWorkspacePackages(
  workspaceRoot: string,
): Promise<PackagesState> {
  // Package names are the keys, and `constructor` is a real package name. The
  // records have no prototype, so a name nothing declares is never found as
  // an inherited property, here or in the code that reads the state.
  const packagesState = Object.create(null) as PackagesState;
  const dependents = new Map<string, string[]>();

  function addDependent(packageName: string, dependentName: string) {
    const names = dependents.get(packageName) ?? [];
    names.push(dependentName);
    dependents.set(packageName, names);
  }

  const packages = await getPackages(workspaceRoot);

  for (const pkg of packages.packages) {
    const name = pkg.packageJson.name;

    const dependencies = Object.create(null) as Record<
      string,
      DependencyDetails[]
    >;

    // A name may appear in several fields (e.g. peer + dev); keep every edge.
    for (const [field, type] of DEPENDENCY_FIELD_TYPES) {
      for (const [dependencyName, versionSpecifier] of Object.entries(
        pkg.packageJson[field] ?? {},
      )) {
        const edges = dependencies[dependencyName] ?? [];
        edges.push({ type, versionSpecifier });
        dependencies[dependencyName] = edges;
      }
    }

    Object.keys(dependencies).forEach((dependencyName) => {
      addDependent(dependencyName, name);
    });

    packagesState[name] = {
      packageJson: pkg.packageJson,
      dependencies,
      absoluteDirPath: pkg.dir,
    };
  }

  // Add dependents to the state
  for (const [packageName, names] of dependents) {
    const packageDetails = packagesState[packageName];

    if (packageDetails) {
      packageDetails.dependents = names;
    }
  }

  return packagesState;
}
