import { describe, expect, test } from 'vitest';
import type { VersionflowConfig } from '@versionflow/config';
import { getSelectedPackageProblem } from '../get-selected-package-problem.js';
import { stripAnsi } from '../../../test-support/strip-ansi.js';

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    main: { type: 'stable', releaseBranch: 'main', include: ['pkg-a'] },
    tools: { type: 'stable', releaseBranch: 'main', include: ['pkg-b'] },
  },
};

const WORKSPACE_PACKAGE_NAMES = new Set(['pkg-a', 'pkg-b', 'pkg-c']);

describe('getSelectedPackageProblem', () => {
  test('has no problem with a workspace package that a flow includes', () => {
    expect(
      getSelectedPackageProblem({
        packageName: 'pkg-b',
        option: '--packages',
        workspacePackageNames: WORKSPACE_PACKAGE_NAMES,
        config: CONFIG,
      }),
    ).toBeUndefined();
  });

  test('reports a package that is not in the workspace', () => {
    expect(
      stripAnsi(
        getSelectedPackageProblem({
          packageName: 'pkg-x',
          option: '--packages',
          workspacePackageNames: WORKSPACE_PACKAGE_NAMES,
          config: CONFIG,
        }) ?? '',
      ),
    ).toBe('Package "pkg-x" passed to --packages is not in the workspace');
  });

  test('reports a workspace package that no flow includes', () => {
    expect(
      stripAnsi(
        getSelectedPackageProblem({
          packageName: 'pkg-c',
          option: '--packages',
          workspacePackageNames: WORKSPACE_PACKAGE_NAMES,
          config: CONFIG,
        }) ?? '',
      ),
    ).toBe(
      'Package "pkg-c" passed to --packages is not included in any release flow',
    );
  });
});
