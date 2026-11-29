import type { PackagesState } from '../../shared/types/packages-state.js';

import path from 'node:path';

/**
 * Which of the packages in `packagesInFlows` the given paths belong to.
 * `changedFiles` are relative to `repoRoot`, the git root.
 *
 * A file belongs to the package with the longest directory that contains it,
 * so a package nested inside another claims its own files. A file inside no
 * such package is left out.
 */
export function mapChangedFilesToPackages({
  changedFiles,
  repoRoot,
  packagesState,
  packagesInFlows,
}: {
  changedFiles: string[];
  repoRoot: string;
  packagesState: PackagesState;
  packagesInFlows: Set<string>;
}): Set<string> {
  const packageDirs = Object.entries(packagesState)
    .filter(([packageName]) => packagesInFlows.has(packageName))
    .map(([packageName, details]) => ({
      packageName,
      dirPath: path.resolve(details.absoluteDirPath),
    }))
    .sort((first, second) => second.dirPath.length - first.dirPath.length);

  const changedPackages = new Set<string>();

  for (const changedFile of changedFiles) {
    const absoluteFilePath = path.resolve(repoRoot, changedFile);

    for (const { packageName, dirPath } of packageDirs) {
      if (isInsideDirectory(absoluteFilePath, dirPath)) {
        changedPackages.add(packageName);
        break;
      }
    }
  }

  return changedPackages;
}

/**
 * Whether the file is the directory or lies below it. A sibling whose name
 * starts the same way (`packages/foobar` for `packages/foo`) is not inside.
 */
function isInsideDirectory(absoluteFilePath: string, dirPath: string): boolean {
  const relativePath = path.relative(dirPath, absoluteFilePath);

  return (
    relativePath === '' ||
    (!relativePath.startsWith('..') && !path.isAbsolute(relativePath))
  );
}
