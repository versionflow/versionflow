import type { PackageJSON } from '@manypkg/tools';

const PINNED_DEPENDENCY_FIELDS = [
  'dependencies',
  'optionalDependencies',
  'peerDependencies',
] as const;

export function buildSnapshotPackageJson(input: {
  packageJson: PackageJSON;
  snapshotVersion: string;
  snapshotPackageNames: ReadonlySet<string>;
  registryUrl: string;
  tag: string;
}): PackageJSON {
  const {
    packageJson,
    snapshotVersion,
    snapshotPackageNames,
    registryUrl,
    tag,
  } = input;
  const result: PackageJSON = structuredClone(packageJson);

  result.version = snapshotVersion;

  for (const field of PINNED_DEPENDENCY_FIELDS) {
    const dependencies = result[field];
    if (!dependencies) continue;
    for (const name of Object.keys(dependencies)) {
      if (snapshotPackageNames.has(name)) {
        dependencies[name] = snapshotVersion;
      }
    }
  }

  // `tag` is a valid npm publishConfig field that @manypkg's type omits.
  const publishConfig: NonNullable<PackageJSON['publishConfig']> & {
    tag: string;
  } = { ...result.publishConfig, registry: registryUrl, tag };
  result.publishConfig = publishConfig;

  return result;
}
