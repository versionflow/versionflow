import type {
  DependencyType,
  PackagesState,
} from '../../shared/types/packages-state.js';

import type { PackageJSON } from '@manypkg/tools';
import type { ReleasePlan } from '../../shared/types/release.js';
import detectIndent from 'detect-indent';
import path from 'node:path';
import { readTextFile, writeTextFile } from '../../effects/fs/index.js';

/**
 * Write the new version and dependency ranges of every package the plan
 * touches, recording each file's original in `originalFiles` first. The
 * packages state is read, never changed.
 */
export async function updatePkgJsonFiles(
  releasePlan: ReleasePlan,
  packagesState: PackagesState,
  originalFiles: Record<string, string | undefined>,
): Promise<void> {
  for (const [pkgName, packageState] of Object.entries(packagesState)) {
    if (
      !releasePlan.packagesToRelease[pkgName] &&
      !releasePlan.versionSpecifiersToUpdate[pkgName]
    ) {
      continue;
    }

    const pkgJsonPath = path.join(packageState.absoluteDirPath, 'package.json');

    const originalRawContent = await readTextFile(pkgJsonPath);
    // Preserve original before any modifications
    if (!originalFiles[pkgJsonPath]) {
      originalFiles[pkgJsonPath] = originalRawContent;
    }

    // A new object, so the packages state passed in is left as it was. The
    // spread keeps the key order, and assigning an existing key keeps its
    // place, so the bytes written are those of updating it in place.
    const packageJson: PackageJSON = { ...packageState.packageJson };

    if (releasePlan.packagesToRelease[pkgName]) {
      packageJson.version = releasePlan.packagesToRelease[pkgName].newVersion;
    }

    if (releasePlan.versionSpecifiersToUpdate[pkgName]) {
      for (const {
        dependencyName,
        newVersionSpecifier,
        dependencyType,
      } of releasePlan.versionSpecifiersToUpdate[pkgName]) {
        const propertyName = getPropertyNameByDependencyType(dependencyType);
        const dependenciesObject = packageJson[propertyName];

        if (!dependenciesObject?.[dependencyName]) {
          throw new Error(
            `Expected package ${pkgName} to have ${dependencyType} dependency on ${dependencyName} with version specifier ${newVersionSpecifier}, but it was not found. This is likely a bug in VersionFlow. Please report it to the maintainers.`,
          );
        }

        packageJson[propertyName] = {
          ...dependenciesObject,
          [dependencyName]: newVersionSpecifier,
        };
      }
    }

    await updatePackageJsonFile(
      pkgJsonPath,
      originalFiles[pkgJsonPath],
      packageJson,
    );
  }
}

function getPropertyNameByDependencyType(
  type: DependencyType,
):
  | 'dependencies'
  | 'devDependencies'
  | 'peerDependencies'
  | 'optionalDependencies' {
  switch (type) {
    case 'prod':
      return 'dependencies';
    case 'dev':
      return 'devDependencies';
    case 'peer':
      return 'peerDependencies';
    case 'optional':
      return 'optionalDependencies';
  }
}

async function updatePackageJsonFile(
  absolutePath: string,
  originalRawContent: string,
  newPackageJson: PackageJSON,
) {
  const indent = detectIndent(originalRawContent).indent || '  ';
  const newContent =
    JSON.stringify(newPackageJson, null, indent) +
    (originalRawContent.endsWith('\n') ? '\n' : '');

  await writeTextFile(absolutePath, newContent);
}
