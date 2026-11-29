import { createNpmAdapter } from './create-npm-adapter.js';
import { createPnpmAdapter } from './create-pnpm-adapter.js';
import { createYarnBerryAdapter } from './create-yarn-berry-adapter.js';
import { detect } from 'package-manager-detector';
import { isYarnBerryProject } from './is-yarn-berry-project.js';
import type { CommonProblem } from '@versionflow/config';
import type { PackageManagerAdapter } from '../../shared/types/publish.js';
import { getWorkspaceRoot } from '../process/index.js';

type PackageManagerDetection =
  | { adapter: PackageManagerAdapter; notice?: string }
  | { problem: CommonProblem };

/**
 * Detect the repository's package manager and return the matching publish
 * adapter. Returns a problem when no supported package manager is found.
 *
 * Yarn classic (1.x) gets the npm adapter, and the outcome then carries a
 * notice saying so.
 */
export async function detectPackageManager(): Promise<PackageManagerDetection> {
  const cwd = getWorkspaceRoot();
  const detected = await detect({ cwd });

  if (!detected) {
    return {
      problem: {
        message:
          'Could not detect a package manager in this repository. VersionFlow supports npm, pnpm and Yarn for publishing.',
      },
    };
  }

  switch (detected.name) {
    case 'npm':
      return { adapter: createNpmAdapter() };
    case 'pnpm':
      return { adapter: createPnpmAdapter() };
    case 'yarn':
      if (await isYarnBerryProject(detected, cwd)) {
        return { adapter: createYarnBerryAdapter() };
      }
      return {
        adapter: createNpmAdapter(),
        notice: 'Yarn classic (1.x) detected: publishing with npm.',
      };
    default:
      return {
        problem: {
          message: `Detected package manager "${detected.name}" is not supported for publishing yet. VersionFlow currently supports npm, pnpm and Yarn.`,
        },
      };
  }
}
