import { describe, expect, it } from 'vitest';

import type { FixtureFlows } from '@versionflow/test-fixtures/fixture';
import type { Repo } from '@versionflow/test-fixtures/repo';
import { createRepo } from '@versionflow/test-fixtures/repo';
import { parseStatusReport } from '../../src/parse-status-report.js';

const PRERELEASE_FLOWS: FixtureFlows = {
  main: {
    type: 'prerelease',
    include: ['app'],
    stableReleaseBranch: 'main',
    prereleaseStages: {
      next: { tag: 'next', releaseBranch: 'release/next' },
    },
  },
};

const FEATURE_CHANGESET = {
  bumpType: 'minor' as const,
  packages: ['app'],
  changelogCategoryLabel: 'Feature',
};

async function expectCleanWorkingTree(repo: Repo) {
  expect(await repo.git(['status', '--porcelain'])).toBe('');
}

describe('status — the preview matches version', () => {
  it('predicts the versions version writes on a stable flow', async () => {
    const repo = await createRepo({
      packages: {
        app: { version: '1.0.0', deps: { ui: '^1.0.0' } },
        ui: { version: '1.0.0' },
      },
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'ui'],
          releaseBranch: 'main',
        },
      },
      changesets: {
        stable: [
          {
            bumpType: 'major',
            packages: ['ui'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'main',
    });

    const result = await repo.run(['status', '--json']);

    expect(result.exitCode).toBe(0);
    await expectCleanWorkingTree(repo);

    expect(
      parseStatusReport(result.stdout).flows[0]?.packagesToRelease,
    ).toEqual([
      {
        name: repo.packageName('app'),
        currentVersion: '1.0.0',
        newVersion: '1.0.1',
        bumpType: 'patch',
        reasons: ['dependency'],
        changesetFiles: [],
      },
      {
        name: repo.packageName('ui'),
        currentVersion: '1.0.0',
        newVersion: '2.0.0',
        bumpType: 'major',
        reasons: ['changeset'],
        changesetFiles: ['.versionflow/stable/a.md'],
      },
    ]);

    expect((await repo.run(['version'])).exitCode).toBe(0);
    expect(await repo.version('app')).toBe('1.0.1');
    expect(await repo.version('ui')).toBe('2.0.0');
  });

  it('predicts the versions version writes on a prerelease stage', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: PRERELEASE_FLOWS,
      changesets: { main: [FEATURE_CHANGESET] },
      branch: 'release/next',
    });

    const report = parseStatusReport(
      (await repo.run(['status', '--json'])).stdout,
    );
    const flow = report.flows[0];

    expect(report.branch).toBe('release/next');
    expect(flow?.stage).toBe('next');
    expect(flow?.prereleaseTag).toBe('next');

    await repo.run(['version']);

    expect(await repo.version('app')).toBe(
      flow?.packagesToRelease[0]?.newVersion,
    );
  });

  it('no longer lists changesets a prerelease stage already released', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: PRERELEASE_FLOWS,
      changesets: { main: [FEATURE_CHANGESET] },
      branch: 'release/next',
    });

    await repo.run(['version']);
    const result = await repo.run(['status', '--json']);
    const report = parseStatusReport(result.stdout);

    expect(result.exitCode).toBe(0);
    expect(report.hasReleases).toBe(false);
    expect(report.flows[0]?.pendingChangesets).toEqual([]);
  });

  it('reports no stage on a prerelease flow’s stable branch, with every changeset pending', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: PRERELEASE_FLOWS,
      changesets: { main: [FEATURE_CHANGESET, FEATURE_CHANGESET] },
      branch: 'main',
    });

    const report = parseStatusReport(
      (await repo.run(['status', '--json'])).stdout,
    );
    const flow = report.flows[0];

    expect(flow?.stage).toBeNull();
    expect(flow?.prereleaseTag).toBeNull();
    expect(flow?.pendingChangesets.map((entry) => entry.file)).toEqual([
      '.versionflow/main/a.md',
      '.versionflow/main/b.md',
    ]);
  });

  it('frames the human output as a preview and writes nothing', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      changesets: { stable: [FEATURE_CHANGESET] },
      branch: 'main',
    });

    const result = await repo.run(['status']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain(
      'Release preview — nothing has been written.',
    );
    expect(result.stdout).toContain('1.1.0');
    await expectCleanWorkingTree(repo);
  });
});
