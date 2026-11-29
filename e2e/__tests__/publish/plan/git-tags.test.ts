import { mkdir, rm, writeFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

import type { FixtureFlows } from '@versionflow/test-fixtures/fixture';
import type { Repo } from '@versionflow/test-fixtures/repo';
import { createPublishRepo } from '../../../src/publish-repo.js';
import { failPublishOf } from '../../../src/fail-publish-of.js';
import { fetchPackageMetadata } from '../../../src/registry/fetch-package-metadata.js';
import path from 'node:path';
import { readPublishReport } from '../../../src/read-publish-report.js';

const STABLE_FLOWS: FixtureFlows = {
  stable: { type: 'stable', include: ['app', 'ui'], releaseBranch: 'main' },
};

function createAppAndUiRepo(flows: FixtureFlows = STABLE_FLOWS) {
  return createPublishRepo({
    packages: {
      app: { version: '1.0.0', deps: { ui: '^1.0.0' } },
      ui: { version: '1.0.0' },
    },
    flows,
    branch: 'main',
  });
}

async function listTags(repo: Repo): Promise<string[]> {
  const output = await repo.git(['tag', '--list']);

  return output === '' ? [] : output.split('\n').sort();
}

async function publishWithReport(repo: Repo, args: string[] = ['--yes']) {
  const result = await repo.run([
    'publish',
    ...args,
    '--report-file',
    'report.json',
  ]);
  const report = await readPublishReport(path.join(repo.dir, 'report.json'));

  return { result, report };
}

describe('publish — git tags', () => {
  it('creates a lightweight tag on HEAD for every published package', async () => {
    const repo = await createAppAndUiRepo();
    const head = await repo.git(['rev-parse', 'HEAD']);

    const { result, report } = await publishWithReport(repo);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Git tags');
    expect(await listTags(repo)).toEqual(
      [
        `${repo.packageName('app')}@1.0.0`,
        `${repo.packageName('ui')}@1.0.0`,
      ].sort(),
    );

    for (const shortName of ['app', 'ui']) {
      const tag = `${repo.packageName(shortName)}@1.0.0`;

      expect(await repo.git(['cat-file', '-t', tag])).toBe('commit');
      expect(await repo.git(['rev-parse', tag])).toBe(head);
    }

    expect(report.gitTags).toEqual([
      expect.objectContaining({
        name: `${repo.packageName('ui')}@1.0.0`,
        commit: head,
        outcome: 'created',
      }),
      expect.objectContaining({
        name: `${repo.packageName('app')}@1.0.0`,
        commit: head,
        outcome: 'created',
      }),
    ]);
  });

  it('a re-run creates nothing new and still exits 0', async () => {
    const repo = await createAppAndUiRepo();

    await repo.run(['publish', '--yes']);
    const tagsBefore = await listTags(repo);

    const { result, report } = await publishWithReport(repo);

    expect(result.exitCode).toBe(0);
    expect(await listTags(repo)).toEqual(tagsBefore);
    expect(report.gitTags?.map((tag) => tag.outcome)).toEqual([
      'alreadyExists',
      'alreadyExists',
    ]);
  });

  it('catches up on a tag missing for a version already on the registry', async () => {
    const repo = await createAppAndUiRepo();

    await repo.run(['publish', '--yes']);
    await repo.git(['tag', '--delete', `${repo.packageName('ui')}@1.0.0`]);

    const { result, report } = await publishWithReport(repo);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Nothing to publish');
    expect(await listTags(repo)).toContain(`${repo.packageName('ui')}@1.0.0`);
    expect(
      report.gitTags?.map((tag) => [tag.package, tag.outcome]).sort(),
    ).toEqual(
      [
        [repo.packageName('app'), 'alreadyExists'],
        [repo.packageName('ui'), 'created'],
      ].sort(),
    );
  });

  it('tags a private package without publishing it', async () => {
    const repo = await createPublishRepo({
      packages: {
        app: { version: '1.0.0' },
        service: { version: '2.3.0', private: true },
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

    const { result, report } = await publishWithReport(repo);

    expect(result.exitCode).toBe(0);
    expect(await listTags(repo)).toEqual(
      [
        `${repo.packageName('app')}@1.0.0`,
        `${repo.packageName('service')}@2.3.0`,
      ].sort(),
    );
    expect(report.packages.map((pkg) => pkg.name)).toEqual([
      repo.packageName('app'),
    ]);
    expect(report.gitTags).toContainEqual(
      expect.objectContaining({
        package: repo.packageName('service'),
        version: '2.3.0',
        outcome: 'created',
      }),
    );
  });

  it('creates no tag for a flow with gitTags: false', async () => {
    const repo = await createPublishRepo({
      packages: {
        app: { version: '1.0.0' },
        tool: { version: '1.0.0' },
      },
      flows: {
        tagged: { type: 'stable', include: ['app'], releaseBranch: 'main' },
        untagged: {
          type: 'stable',
          include: ['tool'],
          releaseBranch: 'main',
          gitTags: false,
        },
      },
      branch: 'main',
    });

    const { result, report } = await publishWithReport(repo);

    expect(result.exitCode).toBe(0);
    expect(
      Object.keys(
        (await fetchPackageMetadata(repo.packageName('tool'))).versions,
      ),
    ).toContain('1.0.0');
    expect(await listTags(repo)).toEqual([`${repo.packageName('app')}@1.0.0`]);
    expect(report.gitTags?.map((tag) => tag.package)).toEqual([
      repo.packageName('app'),
    ]);
  });

  it('a dry run lists the tags it would create and creates none', async () => {
    const repo = await createAppAndUiRepo();

    const { result, report } = await publishWithReport(repo, ['--dry-run']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('would be created');
    expect(await listTags(repo)).toEqual([]);
    expect(report.gitTags?.map((tag) => [tag.name, tag.outcome])).toEqual([
      [`${repo.packageName('ui')}@1.0.0`, 'pending'],
      [`${repo.packageName('app')}@1.0.0`, 'pending'],
    ]);
  });

  it('warns about a tag on another commit and leaves it where it is', async () => {
    const repo = await createAppAndUiRepo();
    const first = await repo.git(['rev-parse', 'HEAD']);

    await repo.git(['tag', `${repo.packageName('ui')}@1.0.0`]);
    await writeFile(path.join(repo.dir, 'NOTES.md'), 'later\n');
    await repo.git(['add', 'NOTES.md']);
    await repo.git(['commit', '-m', 'later']);

    const { result, report } = await publishWithReport(repo);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Left untouched');
    expect(
      await repo.git(['rev-parse', `${repo.packageName('ui')}@1.0.0`]),
    ).toBe(first);
    expect(report.success).toBe(true);
    expect(report.gitTags).toContainEqual(
      expect.objectContaining({
        name: `${repo.packageName('ui')}@1.0.0`,
        outcome: 'conflict',
        existingCommit: first,
      }),
    );
  });

  it('gives a package that failed to publish no tag', async () => {
    const repo = await createAppAndUiRepo();
    await failPublishOf(repo, 'app');

    const { result, report } = await publishWithReport(repo);

    expect(result.exitCode).toBe(1);
    expect(await listTags(repo)).toEqual([`${repo.packageName('ui')}@1.0.0`]);
    expect(report.gitTags?.map((tag) => tag.name)).toEqual([
      `${repo.packageName('ui')}@1.0.0`,
    ]);
  });

  it('exits 1 on a tag it cannot create, reports it, and recovers on a re-run', async () => {
    const repo = await createAppAndUiRepo();
    // A stale ref lock makes `git tag` fail for this one name.
    const lockPath = path.join(
      repo.dir,
      '.git',
      'refs',
      'tags',
      `${repo.packageName('ui')}@1.0.0.lock`,
    );

    await mkdir(path.dirname(lockPath), { recursive: true });
    await writeFile(lockPath, '');

    const failed = await publishWithReport(repo);

    expect(failed.result.exitCode).toBe(1);
    expect(failed.result.stderr).toContain('could not be created');
    expect(failed.report.success).toBe(false);
    expect(failed.report.packages.map((pkg) => pkg.outcome)).toEqual([
      'published',
      'published',
    ]);
    expect(
      failed.report.gitTags?.map((tag) => [tag.name, tag.outcome]),
    ).toEqual([
      [`${repo.packageName('ui')}@1.0.0`, 'failed'],
      [`${repo.packageName('app')}@1.0.0`, 'created'],
    ]);

    await rm(lockPath);

    const rerun = await publishWithReport(repo);

    expect(rerun.result.exitCode).toBe(0);
    expect(rerun.report.success).toBe(true);
    expect(await listTags(repo)).toEqual(
      [
        `${repo.packageName('app')}@1.0.0`,
        `${repo.packageName('ui')}@1.0.0`,
      ].sort(),
    );
  });
});
