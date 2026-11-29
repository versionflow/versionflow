import { describe, expect, it } from 'vitest';

import type { FixtureSpec } from '@versionflow/test-fixtures/fixture';
import type { StatusReport } from '../../src/parse-status-report.js';
import type { VersionReport } from '../../src/parse-version-report.js';
import { createRepo } from '@versionflow/test-fixtures/repo';
import { parseStatusReport } from '../../src/parse-status-report.js';
import { parseVersionReport } from '../../src/parse-version-report.js';

/** The `status --json` part of a `version --json` document. */
function withoutFiles(report: VersionReport): StatusReport {
  return {
    hasReleases: report.hasReleases,
    branch: report.branch,
    flows: report.flows,
  };
}

function stableSpec(): FixtureSpec {
  return {
    packages: {
      app: { version: '1.0.0', deps: { ui: '^1.0.0' } },
      ui: { version: '1.0.0' },
      tools: { version: '1.0.0', devDeps: { ui: '^1.0.0' } },
    },
    flows: {
      stable: {
        type: 'stable',
        include: ['app', 'ui', 'tools'],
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
  };
}

describe('version --json', () => {
  it('reports what status --json predicted, plus the files it touched', async () => {
    const repo = await createRepo(stableSpec());

    const status = await repo.run(['status', '--json']);
    const result = await repo.run(['version', '--json']);

    expect(result.stderr).toBe('');
    expect(result.exitCode).toBe(0);

    const report = parseVersionReport(result.stdout);

    expect(withoutFiles(report)).toEqual(parseStatusReport(status.stdout));
    expect(Object.keys(report)).toEqual([
      'hasReleases',
      'branch',
      'flows',
      'packageJsonFiles',
      'changelogFiles',
      'flowStateFiles',
      'removedChangesetFiles',
    ]);
    expect(report.hasReleases).toBe(true);

    // `tools` only dev-depends on `ui`: its range is rewritten, it is not
    // released, and its package.json is still among the files written.
    expect(report.packageJsonFiles).toEqual([
      'packages/app/package.json',
      'packages/tools/package.json',
      'packages/ui/package.json',
    ]);
    expect(report.changelogFiles).toEqual([
      'packages/app/CHANGELOG.md',
      'packages/ui/CHANGELOG.md',
    ]);
    // A stable flow has no state file.
    expect(report.flowStateFiles).toEqual([]);
    expect(report.removedChangesetFiles).toEqual(['.versionflow/stable/a.md']);
    expect(await repo.changesets('stable')).toEqual([]);

    for (const { name, newVersion } of report.flows[0]?.packagesToRelease ??
      []) {
      const shortName = name.split('/').at(-1) ?? name;
      expect(await repo.version(shortName)).toBe(newVersion);
    }
  });

  it('lists the flow-state file and keeps changesets on a prerelease stage', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: {
        main: {
          type: 'prerelease',
          include: ['app'],
          stableReleaseBranch: 'main',
          prereleaseStages: {
            next: { tag: 'next', releaseBranch: 'release/next' },
          },
        },
      },
      changesets: {
        main: [
          {
            bumpType: 'minor',
            packages: ['app'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'release/next',
    });

    const status = await repo.run(['status', '--json']);
    const result = await repo.run(['version', '--json']);

    expect(result.exitCode).toBe(0);

    const report = parseVersionReport(result.stdout);

    expect(withoutFiles(report)).toEqual(parseStatusReport(status.stdout));
    expect(report.flows[0]).toMatchObject({
      stage: 'next',
      prereleaseTag: 'next',
      packagesToRelease: [{ newVersion: '1.1.0-next.0' }],
    });
    expect(report.packageJsonFiles).toEqual(['packages/app/package.json']);
    expect(report.changelogFiles).toEqual(['packages/app/CHANGELOG.md']);
    expect(report.flowStateFiles).toEqual(['.versionflow/main/state.json']);
    expect(report.removedChangesetFiles).toEqual([]);
  });

  it('prints the report with empty file lists when nothing releases', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      changesets: {
        stable: [{ excludeFromChangelog: true, packages: ['app'] }],
      },
      branch: 'main',
    });

    const status = await repo.run(['status', '--json']);
    const result = await repo.run(['version', '--json']);

    expect(result.exitCode).toBe(0);
    expect(await repo.git(['status', '--porcelain'])).toBe('');

    const report = parseVersionReport(result.stdout);

    expect(withoutFiles(report)).toEqual(parseStatusReport(status.stdout));
    expect(report).toMatchObject({
      hasReleases: false,
      packageJsonFiles: [],
      changelogFiles: [],
      flowStateFiles: [],
      removedChangesetFiles: [],
    });
  });
});
