import { describe, expect, it } from 'vitest';

import type { FixtureFlows } from '@versionflow/test-fixtures/fixture';
import { createRepo } from '@versionflow/test-fixtures/repo';
import { parseStatusReport } from '../../src/parse-status-report.js';

const STABLE_FLOWS: FixtureFlows = {
  stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
};

describe('status — the JSON report', () => {
  it('reports nothing to release with exit 0 and the flow present', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: STABLE_FLOWS,
      branch: 'main',
    });

    const result = await repo.run(['status', '--json']);

    expect(result.exitCode).toBe(0);
    expect(parseStatusReport(result.stdout)).toEqual({
      hasReleases: false,
      branch: 'main',
      flows: [
        {
          name: 'stable',
          type: 'stable',
          stage: null,
          prereleaseTag: null,
          pendingChangesets: [],
          packagesToRelease: [],
        },
      ],
    });

    const humanResult = await repo.run(['status']);

    expect(humanResult.exitCode).toBe(0);
    expect(humanResult.stdout).toContain('Nothing to release');
  });

  it('lists excluded changesets as pending without releasing anything', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: STABLE_FLOWS,
      changesets: {
        stable: [{ excludeFromChangelog: true, packages: ['app'] }],
      },
      branch: 'main',
    });

    const result = await repo.run(['status', '--json']);
    const report = parseStatusReport(result.stdout);
    const pending = report.flows[0]?.pendingChangesets[0];

    expect(result.exitCode).toBe(0);
    expect(report.hasReleases).toBe(false);
    expect(pending?.excludeFromChangelog).toBe(true);
    expect(Object.keys(pending ?? {})).not.toContain('bumpType');
    expect(Object.keys(pending ?? {})).not.toContain('changelogCategoryLabel');
  });

  it('shows excluded-only changesets in the human output without claiming version removes them', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: STABLE_FLOWS,
      changesets: {
        stable: [{ excludeFromChangelog: true, packages: ['app'] }],
      },
      branch: 'main',
    });

    const result = await repo.run(['status']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Nothing to release');
    expect(result.stdout).toContain('a.md');
    expect(result.stdout).not.toContain('Removed changesets');

    await repo.run(['version']);

    expect(await repo.changesets('stable')).toEqual(['a.md']);
  });

  it('gives a package named in a changeset whose dependency also left its range both reasons', async () => {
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
          {
            bumpType: 'patch',
            packages: ['app'],
            changelogCategoryLabel: 'Fix',
          },
        ],
      },
      branch: 'main',
    });

    const report = parseStatusReport(
      (await repo.run(['status', '--json'])).stdout,
    );
    const app = report.flows[0]?.packagesToRelease.find(
      (entry) => entry.name === repo.packageName('app'),
    );

    expect(app).toMatchObject({
      reasons: ['changeset', 'dependency'],
      changesetFiles: ['.versionflow/stable/b.md'],
    });
  });

  it('gives a linked package released only by its batch the sameVersion reason', async () => {
    const repo = await createRepo({
      packages: {
        app: { version: '1.0.0' },
        lib: { version: '1.0.0' },
      },
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'lib'],
          releaseBranch: 'main',
          sameVersionPackages: [['app', 'lib']],
        },
      },
      changesets: {
        stable: [
          {
            bumpType: 'minor',
            packages: ['app'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'main',
    });

    const report = parseStatusReport(
      (await repo.run(['status', '--json'])).stdout,
    );
    const lib = report.flows[0]?.packagesToRelease.find(
      (entry) => entry.name === repo.packageName('lib'),
    );

    expect(lib).toMatchObject({
      newVersion: '1.1.0',
      reasons: ['sameVersion'],
      changesetFiles: [],
    });
  });

  it('prints exactly one JSON document on stdout', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: STABLE_FLOWS,
      changesets: {
        stable: [
          {
            bumpType: 'patch',
            packages: ['app'],
            changelogCategoryLabel: 'Fix',
            body: 'Fix a crash.',
          },
        ],
      },
      branch: 'main',
    });

    const result = await repo.run(['status', '--json']);
    const report = parseStatusReport(result.stdout);

    expect(result.stdout.endsWith('}\n')).toBe(true);
    expect(report.hasReleases).toBe(true);
    expect(report.flows[0]?.pendingChangesets[0]?.message).toBe('Fix a crash.');
  });

  it('restricts the report to the flows passed with --flows', async () => {
    const repo = await createRepo({
      packages: {
        app: { version: '1.0.0' },
        lib: { version: '1.0.0' },
      },
      flows: {
        a: { type: 'stable', include: ['app'], releaseBranch: 'main' },
        b: { type: 'stable', include: ['lib'], releaseBranch: 'main' },
      },
      branch: 'main',
    });

    const result = await repo.run(['status', '--json', '--flows', 'a']);

    expect(result.exitCode).toBe(0);
    expect(
      parseStatusReport(result.stdout).flows.map((flow) => flow.name),
    ).toEqual(['a']);
  });
});
