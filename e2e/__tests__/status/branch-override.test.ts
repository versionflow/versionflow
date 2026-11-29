import { describe, expect, it } from 'vitest';

import type { FixtureFlows } from '@versionflow/test-fixtures/fixture';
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

describe('status --branch', () => {
  it('reports the plan of the named stage branch from another branch', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: PRERELEASE_FLOWS,
      changesets: { main: [FEATURE_CHANGESET] },
      branch: 'feature/thing',
    });

    const result = await repo.run([
      'status',
      '--branch',
      'release/next',
      '--json',
    ]);
    const report = parseStatusReport(result.stdout);

    expect(result.exitCode).toBe(0);
    expect(report.branch).toBe('release/next');
    expect(report.flows[0]?.stage).toBe('next');
    expect(report.flows[0]?.packagesToRelease[0]?.newVersion).toBe(
      '1.1.0-next.0',
    );
  });

  it('works in a detached HEAD', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: PRERELEASE_FLOWS,
      changesets: { main: [FEATURE_CHANGESET] },
      branch: 'feature/thing',
    });
    await repo.git(['checkout', '-q', '--detach']);

    const result = await repo.run([
      'status',
      '--branch',
      'release/next',
      '--json',
    ]);

    expect(result.exitCode).toBe(0);
    expect(parseStatusReport(result.stdout).branch).toBe('release/next');
  });

  it('notes the overridden branch in the human output', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: PRERELEASE_FLOWS,
      changesets: { main: [FEATURE_CHANGESET] },
      branch: 'feature/thing',
    });

    const result = await repo.run(['status', '--branch', 'main']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Previewing as branch "main".');
    expect(result.stdout).toContain('1.0.0 → 1.1.0');
  });

  it('fails naming --branch when no selected flow allows the named branch', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: PRERELEASE_FLOWS,
      branch: 'main',
    });

    const result = await repo.run([
      'status',
      '--branch',
      'feature/thing',
      '--json',
    ]);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(
      'Cannot run "status" command for branch "feature/thing" given by --branch.',
    );
    expect(result.stderr).toContain(
      'Pass a valid branch for the selected flow(s) to --branch and retry.',
    );
    expect(result.stdout).toBe('');
  });

  it('rejects an empty --branch', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: PRERELEASE_FLOWS,
      branch: 'main',
    });

    const result = await repo.run(['status', '--branch', ' ', '--json']);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('--branch must not be empty');
    expect(result.stdout).toBe('');
  });
});
