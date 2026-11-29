import type {
  ChangesetReleasePlan,
  PackageBumps,
  PackageReleaseInfo,
  ReleasePlan,
} from '../../../shared/types/release.js';
import { describe, expect, test } from 'vitest';

import type { Changeset } from '../../../shared/types/changeset.js';
import type { VersionflowConfig } from '@versionflow/config';
import { buildStatusReport } from '../build-status-report.js';
import { changeset } from '../../../test-support/changeset.js';

const REPOSITORY_ROOT = '/repo';

function release(oldVersion: string, newVersion: string): PackageReleaseInfo {
  return {
    oldVersion,
    newVersion,
    pkgJsonAbsolutePath: '/unused/package.json',
    changelogAbsolutePath: '/unused/CHANGELOG.md',
    releaseMessagesPerCategory: {},
  };
}

function releasePlan(
  packagesToRelease: Record<string, PackageReleaseInfo>,
): ReleasePlan {
  return {
    packagesToRelease,
    versionSpecifiersToUpdate: {},
    changesetPathsToRemove: [],
    updatedFlowStates: {},
  };
}

const STABLE_CONFIG: VersionflowConfig = {
  releaseFlows: {
    stable: { type: 'stable', releaseBranch: 'main', include: ['a', 'b'] },
  },
};

const PRERELEASE_CONFIG: VersionflowConfig = {
  releaseFlows: {
    main: {
      type: 'prerelease',
      stableReleaseBranch: 'main',
      prereleaseStages: {
        next: { tag: 'next', releaseBranch: 'release/next' },
      },
      include: ['a'],
    },
  },
};

function build(input: {
  config: VersionflowConfig;
  flows: string[];
  changesetsReleasePlan: ChangesetReleasePlan;
  releasePlan?: ReleasePlan;
  packageBumps?: PackageBumps;
  branch?: string;
}) {
  return buildStatusReport({
    branch: input.branch ?? 'main',
    flows: input.flows,
    config: input.config,
    changesetsReleasePlan: input.changesetsReleasePlan,
    releasePlan: input.releasePlan ?? releasePlan({}),
    packageBumps: input.packageBumps ?? {},
    workspaceRoot: REPOSITORY_ROOT,
  });
}

describe('buildStatusReport', () => {
  test('reports a stable flow with one released package', () => {
    const report = build({
      config: STABLE_CONFIG,
      flows: ['stable'],
      changesetsReleasePlan: {
        stable: {
          releaseStage: 'stable',
          changesets: [changeset('/repo/.versionflow/stable/a.md', ['a'])],
        },
      },
      releasePlan: releasePlan({ a: release('1.0.0', '1.1.0') }),
      packageBumps: { a: { bumpType: 'minor', reasons: ['changeset'] } },
    });

    expect(report).toEqual({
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
  });

  test('reports the stage and tag of a prerelease stage', () => {
    const report = build({
      config: PRERELEASE_CONFIG,
      flows: ['main'],
      branch: 'release/next',
      changesetsReleasePlan: {
        main: { releaseStage: 'next', prereleaseTag: 'next', changesets: [] },
      },
    });

    expect(report.flows[0]).toMatchObject({
      type: 'prerelease',
      stage: 'next',
      prereleaseTag: 'next',
    });
  });

  test('reports a null stage and tag for a prerelease flow on its stable branch', () => {
    const report = build({
      config: PRERELEASE_CONFIG,
      flows: ['main'],
      changesetsReleasePlan: {
        main: { releaseStage: 'stable', changesets: [] },
      },
    });

    expect(report.flows[0]).toMatchObject({
      type: 'prerelease',
      stage: null,
      prereleaseTag: null,
    });
  });

  test('omits bumpType and changelogCategoryLabel for an excluded changeset and leaves it out of changesetFiles', () => {
    const excluded: Changeset = {
      excludeFromChangelog: true,
      packages: ['a'],
      message: 'Internal',
      absoluteFilePath: `${REPOSITORY_ROOT}/.versionflow/stable/b.md`,
    };

    const report = build({
      config: STABLE_CONFIG,
      flows: ['stable'],
      changesetsReleasePlan: {
        stable: {
          releaseStage: 'stable',
          changesets: [
            changeset('/repo/.versionflow/stable/a.md', ['a']),
            excluded,
          ],
        },
      },
      releasePlan: releasePlan({ a: release('1.0.0', '1.1.0') }),
      packageBumps: { a: { bumpType: 'minor', reasons: ['changeset'] } },
    });

    // Strict, so a key present with an `undefined` value fails too
    expect(report.flows[0]?.pendingChangesets[1]).toStrictEqual({
      file: '.versionflow/stable/b.md',
      packages: ['a'],
      excludeFromChangelog: true,
      message: 'Internal',
    });
    expect(report.flows[0]?.packagesToRelease[0]?.changesetFiles).toEqual([
      '.versionflow/stable/a.md',
    ]);
  });

  test('reports a flow with nothing pending, and no releases', () => {
    const report = build({
      config: STABLE_CONFIG,
      flows: ['stable'],
      changesetsReleasePlan: {
        stable: { releaseStage: 'stable', changesets: [] },
      },
    });

    expect(report.hasReleases).toBe(false);
    expect(report.flows).toEqual([
      {
        name: 'stable',
        type: 'stable',
        stage: null,
        prereleaseTag: null,
        pendingChangesets: [],
        packagesToRelease: [],
      },
    ]);
  });

  test('sorts changesets by file and orders packages by the flow include order', () => {
    const report = build({
      config: STABLE_CONFIG,
      flows: ['stable'],
      changesetsReleasePlan: {
        stable: {
          releaseStage: 'stable',
          changesets: [
            changeset('/repo/.versionflow/stable/b.md', ['b']),
            changeset('/repo/.versionflow/stable/a.md', ['a', 'b']),
          ],
        },
      },
      releasePlan: releasePlan({
        b: release('1.0.0', '1.1.0'),
        a: release('1.0.0', '1.1.0'),
      }),
      packageBumps: {
        b: { bumpType: 'minor', reasons: ['changeset'] },
        a: { bumpType: 'minor', reasons: ['changeset'] },
      },
    });

    const flow = report.flows[0];

    expect(flow?.pendingChangesets.map((entry) => entry.file)).toEqual([
      '.versionflow/stable/a.md',
      '.versionflow/stable/b.md',
    ]);
    expect(flow?.packagesToRelease.map((entry) => entry.name)).toEqual([
      'a',
      'b',
    ]);
    expect(flow?.packagesToRelease[1]?.changesetFiles).toEqual([
      '.versionflow/stable/a.md',
      '.versionflow/stable/b.md',
    ]);
  });

  test('keeps packages and changeset files scoped to their own flow', () => {
    const config: VersionflowConfig = {
      releaseFlows: {
        x: { type: 'stable', releaseBranch: 'main', include: ['a'] },
        y: { type: 'stable', releaseBranch: 'main', include: ['b'] },
      },
    };

    const report = build({
      config,
      flows: ['x', 'y'],
      changesetsReleasePlan: {
        x: {
          releaseStage: 'stable',
          changesets: [changeset('/repo/.versionflow/x/a.md', ['a'])],
        },
        y: {
          releaseStage: 'stable',
          changesets: [changeset('/repo/.versionflow/y/a.md', ['b', 'a'])],
        },
      },
      releasePlan: releasePlan({
        a: release('1.0.0', '1.1.0'),
        b: release('1.0.0', '1.1.0'),
      }),
      packageBumps: {
        a: { bumpType: 'minor', reasons: ['changeset'] },
        b: { bumpType: 'minor', reasons: ['changeset'] },
      },
    });

    const [flowX, flowY] = report.flows;

    expect(flowX?.packagesToRelease.map((entry) => entry.name)).toEqual(['a']);
    expect(flowX?.packagesToRelease[0]?.changesetFiles).toEqual([
      '.versionflow/x/a.md',
    ]);
    expect(flowY?.packagesToRelease.map((entry) => entry.name)).toEqual(['b']);
  });

  test('follows the order of the selected flows', () => {
    const config: VersionflowConfig = {
      releaseFlows: {
        x: { type: 'stable', releaseBranch: 'main', include: ['a'] },
        y: { type: 'stable', releaseBranch: 'main', include: ['b'] },
      },
    };

    const report = build({
      config,
      flows: ['y', 'x'],
      changesetsReleasePlan: {
        x: { releaseStage: 'stable', changesets: [] },
        y: { releaseStage: 'stable', changesets: [] },
      },
    });

    expect(report.flows.map((flow) => flow.name)).toEqual(['y', 'x']);
  });

  test('trims the changeset message', () => {
    const report = build({
      config: STABLE_CONFIG,
      flows: ['stable'],
      changesetsReleasePlan: {
        stable: {
          releaseStage: 'stable',
          changesets: [
            changeset('/repo/.versionflow/stable/a.md', ['a'], {
              message: '  hi\n',
            }),
          ],
        },
      },
    });

    expect(report.flows[0]?.pendingChangesets[0]?.message).toBe('hi');
  });
});
