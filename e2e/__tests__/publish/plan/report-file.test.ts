import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

import type { FixtureFlows } from '@versionflow/test-fixtures/fixture';
import { createPublishRepo } from '../../../src/publish-repo.js';
import { failPublishOf } from '../../../src/fail-publish-of.js';
import { pathExists } from '../../../src/path-exists.js';
import path from 'node:path';
import { readPublishReport } from '../../../src/read-publish-report.js';
import { registryUrl } from '../../../src/registry/registry-url.js';

const STABLE_FLOWS: FixtureFlows = {
  stable: { type: 'stable', include: ['app', 'ui'], releaseBranch: 'main' },
};

function createAppAndUiRepo() {
  return createPublishRepo({
    packages: {
      app: { version: '1.0.0', deps: { ui: '^1.0.0' } },
      ui: { version: '1.0.0' },
    },
    flows: STABLE_FLOWS,
    branch: 'main',
  });
}

describe('publish — report file', () => {
  it('writes a published report on a real run', async () => {
    const repo = await createAppAndUiRepo();

    const result = await repo.run([
      'publish',
      '--yes',
      '--report-file',
      'report.json',
    ]);

    expect(result.exitCode).toBe(0);

    const report = await readPublishReport(path.join(repo.dir, 'report.json'));
    const head = await repo.git(['rev-parse', 'HEAD']);

    expect(report).toEqual({
      dryRun: false,
      cancelled: false,
      branch: 'main',
      success: true,
      packages: ['ui', 'app'].map((shortName) => ({
        name: repo.packageName(shortName),
        flow: 'stable',
        version: '1.0.0',
        tag: 'latest',
        registry: registryUrl(),
        outcome: 'published',
      })),
      gitTags: ['ui', 'app'].map((shortName) => ({
        name: `${repo.packageName(shortName)}@1.0.0`,
        package: repo.packageName(shortName),
        flow: 'stable',
        version: '1.0.0',
        commit: head,
        outcome: 'created',
      })),
    });
  });

  it('dry run matches the real run that follows', async () => {
    const repo = await createAppAndUiRepo();

    const dryRun = await repo.run([
      'publish',
      '--dry-run',
      '--report-file',
      'dry.json',
    ]);
    const real = await repo.run([
      'publish',
      '--yes',
      '--report-file',
      'real.json',
    ]);

    expect(dryRun.exitCode).toBe(0);
    expect(real.exitCode).toBe(0);

    const dryReport = await readPublishReport(path.join(repo.dir, 'dry.json'));
    const realReport = await readPublishReport(
      path.join(repo.dir, 'real.json'),
    );

    expect(dryReport.dryRun).toBe(true);
    expect(dryReport.success).toBe(true);
    expect(dryReport.packages.map((p) => p.outcome)).toEqual([
      'pending',
      'pending',
    ]);
    // `published` rather than `alreadyPublished`: the dry run pushed nothing.
    expect(realReport.packages.map((p) => p.outcome)).toEqual([
      'published',
      'published',
    ]);

    const asPublished = dryReport.packages.map((pkg) => ({
      ...pkg,
      outcome: 'published',
    }));

    expect(asPublished).toEqual(realReport.packages);
  });

  it('reports next on a prerelease stage', async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '1.1.0-next.0' } },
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
      branch: 'main',
    });

    await repo.checkout('release/next');

    const result = await repo.run([
      'publish',
      '--dry-run',
      '--report-file',
      'report.json',
    ]);

    expect(result.exitCode).toBe(0);

    const report = await readPublishReport(path.join(repo.dir, 'report.json'));

    expect(report.branch).toBe('release/next');
    expect(report.packages).toEqual([
      expect.objectContaining({ version: '1.1.0-next.0', tag: 'next' }),
    ]);
  });

  it('reports already-published packages on a re-run', async () => {
    const repo = await createAppAndUiRepo();

    await repo.run(['publish', '--yes']);
    const rerun = await repo.run([
      'publish',
      '--yes',
      '--report-file',
      'report.json',
    ]);

    expect(rerun.exitCode).toBe(0);

    const report = await readPublishReport(path.join(repo.dir, 'report.json'));

    expect(report.success).toBe(true);
    expect(report.packages).toEqual(
      ['app', 'ui'].map((shortName) => ({
        name: repo.packageName(shortName),
        flow: 'stable',
        version: '1.0.0',
        outcome: 'alreadyPublished',
      })),
    );
    expect(report.gitTags?.map((tag) => tag.outcome)).toEqual([
      'alreadyExists',
      'alreadyExists',
    ]);
  });

  it('records partial failure before exiting', async () => {
    const repo = await createPublishRepo({
      packages: {
        core: { version: '1.0.0' },
        mid: { version: '1.0.0', deps: { core: '^1.0.0' } },
        app: { version: '1.0.0', deps: { mid: '^1.0.0' } },
      },
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'mid', 'core'],
          releaseBranch: 'main',
        },
      },
      branch: 'main',
    });

    await failPublishOf(repo, 'mid');

    const result = await repo.run([
      'publish',
      '--yes',
      '--report-file',
      'report.json',
    ]);

    expect(result.exitCode).toBe(1);

    const report = await readPublishReport(path.join(repo.dir, 'report.json'));

    expect(report.success).toBe(false);
    expect(report.packages.map((p) => [p.name, p.outcome])).toEqual([
      [repo.packageName('core'), 'published'],
      [repo.packageName('mid'), 'failed'],
      [repo.packageName('app'), 'skipped'],
    ]);
    expect(report.packages[1]?.error).toEqual(expect.any(String));
    expect(report.packages[1]?.error).not.toBe('');
  });

  it('omits private packages', async () => {
    const repo = await createPublishRepo({
      packages: {
        app: { version: '1.0.0' },
        service: { version: '1.0.0', private: true },
      },
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'service'],
          releaseBranch: 'main',
        },
      },
      branch: 'main',
    });

    await repo.run(['publish', '--dry-run', '--report-file', 'report.json']);

    const report = await readPublishReport(path.join(repo.dir, 'report.json'));

    expect(report.packages.map((p) => p.name)).toEqual([
      repo.packageName('app'),
    ]);
  });

  it('writes no file when planning fails', async () => {
    const repo = await createAppAndUiRepo();

    await repo.checkout('feature');

    const result = await repo.run([
      'publish',
      '--dry-run',
      '--report-file',
      'report.json',
    ]);

    expect(result.exitCode).toBe(1);
    expect(await pathExists(path.join(repo.dir, 'report.json'))).toBe(false);
  });

  it('creates parent directories and overwrites an existing file', async () => {
    const repo = await createAppAndUiRepo();
    const reportPath = path.join(repo.dir, 'out/nested/report.json');
    const args = [
      'publish',
      '--dry-run',
      '--report-file',
      'out/nested/report.json',
    ];

    expect((await repo.run(args)).exitCode).toBe(0);
    await readPublishReport(reportPath);

    await writeFile(reportPath, 'stale');

    expect((await repo.run(args)).exitCode).toBe(0);
    expect(await readFile(reportPath, 'utf8')).toMatch(/\n$/);
    expect((await readPublishReport(reportPath)).dryRun).toBe(true);
  });

  it('fails clearly when the path is a directory', async () => {
    const repo = await createAppAndUiRepo();

    await mkdir(path.join(repo.dir, 'taken'));

    const result = await repo.run([
      'publish',
      '--dry-run',
      '--report-file',
      'taken',
    ]);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('Could not write the publish report to');
    expect(result.stderr).not.toContain('Publish failed');
  });
});
