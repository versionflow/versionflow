import type { ChangesetFrontMatter } from '../../shared/types/changeset.js';
import type { PackagesState } from '../../shared/types/packages-state.js';
import type { CommonProblem, ReleaseFlow } from '@versionflow/config';
import { flowName, pkgName } from '../formatting/index.js';

export function validateChangesetPackages(
  changesetFrontMatter: ChangesetFrontMatter,
  flowConfig: ReleaseFlow,
  flowNameValue: string,
  packagesState: PackagesState,
): CommonProblem[] {
  // A package missing from the workspace is reported as such rather than as
  // "not included": adding it to "include" would not fix the changeset.
  const problems: CommonProblem[] = changesetFrontMatter.packages.flatMap(
    (packageName): CommonProblem[] => {
      if (!packagesState[packageName]) {
        return [
          {
            message: `Package "${pkgName(packageName)}" does not exist in the workspace.`,
            location: { kind: 'json', value: 'packages' },
          },
        ];
      }

      if (!flowConfig.include.includes(packageName)) {
        return [
          {
            message: `Package "${pkgName(packageName)}" is not included in "${flowName(flowNameValue)}" release flow config "include" array.`,
            location: { kind: 'json', value: 'packages' },
          },
        ];
      }

      return [];
    },
  );

  return problems;
}
