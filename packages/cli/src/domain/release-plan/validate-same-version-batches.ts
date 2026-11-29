import {
  COLUMN_GAP,
  indent,
  jsonPath,
  pkgName,
  pkgVersion,
} from '../formatting/index.js';
import type { CommonProblem, VersionflowConfig } from '@versionflow/config';

import type { PackagesState } from '../../shared/types/packages-state.js';
import type { ValidationProblemGroup } from '../../shared/types/validation-problem-group.js';
import { getConfigAbsolutePath } from '@versionflow/config';
import { getSameVersionBatches } from './get-same-version-batches.js';

/**
 * Checks that the packages of every `sameVersionPackages` batch of the given
 * flows are on one version. Every batch member must be in `packagesState`.
 *
 * @returns One group holding every problem, in batch order, or undefined when
 * every linked batch is on one version
 */
export function validateSameVersionBatches(
  flowNames: string[],
  config: VersionflowConfig,
  packagesState: PackagesState,
  workspaceRoot: string,
): ValidationProblemGroup | undefined {
  const problems: CommonProblem[] = [];

  for (const batch of getSameVersionBatches(flowNames, config)) {
    const location = {
      kind: 'json' as const,
      value: `releaseFlows.${batch.flowName}.sameVersionPackages.${String(batch.batchIndex)}`,
    };

    const versions = batch.packages.map(
      (packageName) => packagesState[packageName]?.packageJson.version ?? '',
    );

    if (new Set(versions).size <= 1) {
      continue;
    }

    const members = batch.packages
      .map((packageName, index) =>
        indent(
          3,
          `${pkgName(packageName)}${COLUMN_GAP}${pkgVersion(versions[index] ?? '')}`,
        ),
      )
      .join('\n');

    problems.push({
      message:
        'Packages linked by "sameVersionPackages" must be on the same version before a release:\n' +
        `${indent(2, jsonPath(location.value))}\n` +
        members,
    });
  }

  if (problems.length === 0) return undefined;

  return {
    fileAbsolutePath: getConfigAbsolutePath(workspaceRoot),
    activity: 'checking linked package versions',
    problems,
  };
}
