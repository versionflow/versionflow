import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { DetectResult } from 'package-manager-detector';

/**
 * Tell Yarn Berry (2+) from Yarn classic (1.x) for a project `detect()` already
 * identified as Yarn.
 *
 * - A `packageManager` (or `devEngines`) field settles it: the detector reports
 *   the agent `yarn@berry` for any major above 1, and a version for `yarn@1.x`.
 * - With only a lockfile to go on, the nearest `yarn.lock` decides. Berry
 *   writes a YAML lockfile with a `__metadata:` block; classic writes
 *   `# yarn lockfile v1`. A `.yarnrc.yml` beside it (Berry's config file;
 *   classic uses `.yarnrc`) breaks the tie for an empty lockfile.
 */
export async function isYarnBerryProject(
  detected: DetectResult,
  cwd: string,
): Promise<boolean> {
  if (detected.agent === 'yarn@berry') {
    return true;
  }

  if (detected.version !== undefined) {
    return false;
  }

  let directory = path.resolve(cwd);

  for (;;) {
    const lockfilePath = path.join(directory, 'yarn.lock');

    if (await exists(lockfilePath)) {
      const lockfile = await readFile(lockfilePath, 'utf-8');

      return (
        /^__metadata:/m.test(lockfile) ||
        (!lockfile.includes('yarn lockfile v1') &&
          (await exists(path.join(directory, '.yarnrc.yml'))))
      );
    }

    const parent = path.dirname(directory);

    if (parent === directory) {
      return false;
    }

    directory = parent;
  }
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}
