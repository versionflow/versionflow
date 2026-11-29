import { describe, expect, test } from 'vitest';

import type { ChangesetFrontMatter } from '../../../shared/types/changeset.js';
import type { PackagesState } from '../../../shared/types/packages-state.js';
import type { ReleaseFlow } from '@versionflow/config';
import { validateChangesetPackages } from '../validate-changeset-packages.js';
import { stripAnsi } from '../../../test-support/strip-ansi.js';
import { packageDetails } from '../../../test-support/package-details.js';

const FLOW_CONFIG: ReleaseFlow = {
  type: 'stable',
  include: ['app'],
  releaseBranch: 'main',
};

const PACKAGES_STATE: PackagesState = {
  app: packageDetails('app', '1.0.0'),
  lib: packageDetails('lib', '1.0.0'),
};

function frontMatter(packages: string[]): ChangesetFrontMatter {
  return { bumpType: 'patch', changelogCategoryLabel: 'Fixes', packages };
}

function problemMessages(packages: string[]): string[] {
  return validateChangesetPackages(
    frontMatter(packages),
    FLOW_CONFIG,
    'stable',
    PACKAGES_STATE,
  ).map((problem) => stripAnsi(problem.message));
}

describe('validateChangesetPackages', () => {
  test('accepts a changeset naming a workspace package included in the flow', () => {
    expect(
      validateChangesetPackages(
        frontMatter(['app']),
        FLOW_CONFIG,
        'stable',
        PACKAGES_STATE,
      ),
    ).toEqual([]);
  });

  test('rejects a package that is not in the workspace, without also calling it not included', () => {
    expect(problemMessages(['ghost'])).toEqual([
      'Package "ghost" does not exist in the workspace.',
    ]);
  });

  test('rejects a workspace package the flow does not include', () => {
    expect(problemMessages(['lib'])).toEqual([
      'Package "lib" is not included in "stable" release flow config "include" array.',
    ]);
  });

  test('reports every bad package in one go', () => {
    expect(problemMessages(['ghost', 'app', 'lib'])).toEqual([
      'Package "ghost" does not exist in the workspace.',
      'Package "lib" is not included in "stable" release flow config "include" array.',
    ]);
  });
});
