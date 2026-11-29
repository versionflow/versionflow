import type {
  AppliedReleaseFiles,
  ChangesetReleasePlan,
  PackageBumps,
  ReleasePlan,
} from '../../../shared/types/release.js';
import { describe, expect, test } from 'vitest';

import type { VersionflowConfig } from '@versionflow/config';
import { buildVersionReport } from '../build-version-report.js';

const REPOSITORY_ROOT = '/repo';

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    stable: { type: 'stable', releaseBranch: 'main', include: ['a', 'b'] },
  },
};

const CHANGESETS_RELEASE_PLAN: ChangesetReleasePlan = {
  stable: {
    releaseStage: 'stable',
    changesets: [
      {
        bumpType: 'minor',
        changelogCategoryLabel: 'Features',
        packages: ['a'],
        message: 'A change\n',
        absoluteFilePath: `${REPOSITORY_ROOT}/.versionflow/stable/a.md`,
      },
    ],
  },
};

const RELEASE_PLAN: ReleasePlan = {
  packagesToRelease: {
    a: {
      oldVersion: '1.0.0',
      newVersion: '1.1.0',
      pkgJsonAbsolutePath: `${REPOSITORY_ROOT}/packages/a/package.json`,
      changelogAbsolutePath: `${REPOSITORY_ROOT}/packages/a/CHANGELOG.md`,
      releaseMessagesPerCategory: { Features: ['A change'] },
    },
  },
  versionSpecifiersToUpdate: {},
  changesetPathsToRemove: [`${REPOSITORY_ROOT}/.versionflow/stable/a.md`],
  updatedFlowStates: {},
};

const PACKAGE_BUMPS: PackageBumps = {
  a: { bumpType: 'minor', reasons: ['changeset'] },
};

function build(appliedFiles: AppliedReleaseFiles | undefined) {
  return buildVersionReport({
    branch: 'main',
    flows: ['stable'],
    config: CONFIG,
    releasePlan: RELEASE_PLAN,
    changesetsReleasePlan: CHANGESETS_RELEASE_PLAN,
    packageBumps: PACKAGE_BUMPS,
    appliedFiles,
    workspaceRoot: REPOSITORY_ROOT,
  });
}

describe('buildVersionReport', () => {
  test('is the status report for the same plan plus the touched files', () => {
    const report = build({
      packageJsonFiles: [
        `${REPOSITORY_ROOT}/packages/b/package.json`,
        `${REPOSITORY_ROOT}/packages/a/package.json`,
      ],
      // A stable flow has no state file.
      flowStateFiles: [],
      changelogFiles: [`${REPOSITORY_ROOT}/packages/a/CHANGELOG.md`],
      removedChangesetFiles: [`${REPOSITORY_ROOT}/.versionflow/stable/a.md`],
    });

    const {
      packageJsonFiles,
      changelogFiles,
      flowStateFiles,
      removedChangesetFiles,
      ...statusPart
    } = report;

    expect(statusPart).toEqual({
      hasReleases: true,
      branch: 'main',
      flows: [
        {
          name: 'stable',
          type: 'stable',
          stage: null,
          prereleaseTag: null,
          pendingChangesets: [
            {
              file: '.versionflow/stable/a.md',
              packages: ['a'],
              bumpType: 'minor',
              changelogCategoryLabel: 'Features',
              excludeFromChangelog: false,
              message: 'A change',
            },
          ],
          packagesToRelease: [
            {
              name: 'a',
              currentVersion: '1.0.0',
              newVersion: '1.1.0',
              bumpType: 'minor',
              reasons: ['changeset'],
              changesetFiles: ['.versionflow/stable/a.md'],
            },
          ],
        },
      ],
    });

    // Relative, `/`-separated and sorted
    expect(packageJsonFiles).toEqual([
      'packages/a/package.json',
      'packages/b/package.json',
    ]);
    expect(changelogFiles).toEqual(['packages/a/CHANGELOG.md']);
    expect(flowStateFiles).toEqual([]);
    expect(removedChangesetFiles).toEqual(['.versionflow/stable/a.md']);
  });

  test('reports empty file lists when nothing was applied', () => {
    const report = build(undefined);

    expect(report.packageJsonFiles).toEqual([]);
    expect(report.changelogFiles).toEqual([]);
    expect(report.flowStateFiles).toEqual([]);
    expect(report.removedChangesetFiles).toEqual([]);
  });

  test('puts the touched-file lists after the status fields', () => {
    expect(Object.keys(build(undefined))).toEqual([
      'hasReleases',
      'branch',
      'flows',
      'packageJsonFiles',
      'changelogFiles',
      'flowStateFiles',
      'removedChangesetFiles',
    ]);
  });
});
