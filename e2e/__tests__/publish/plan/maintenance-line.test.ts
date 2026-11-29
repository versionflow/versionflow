import { describe, expect, it } from 'vitest';
import { readFile, writeFile } from 'node:fs/promises';

import type { FixtureFlows } from '@versionflow/test-fixtures/fixture';
import type { Repo } from '@versionflow/test-fixtures/repo';
import { pathExists } from '../../../src/path-exists.js';
import { createPublishRepo } from '../../../src/publish-repo.js';
import { normalizeCliResult } from '../../../src/normalize-cli-result.js';
import { fetchPackageMetadata } from '../../../src/registry/fetch-package-metadata.js';
import path from 'node:path';

const FLOWS: FixtureFlows = {
  main: { type: 'stable', include: ['app'], releaseBranch: 'main' },
};

/**
 * Edit the stable flow `main` the way a maintenance branch does: point it at
 * that branch and, optionally, give it its own dist-tag.
 */
async function configureMaintenanceFlow(
  repo: Repo,
  releaseBranch: string,
  distTag: string | undefined,
): Promise<void> {
  const configPath = path.join(repo.dir, '.versionflow', 'config.json');
  const config = JSON.parse(await readFile(configPath, 'utf8')) as {
    releaseFlows: Record<string, Record<string, unknown>>;
  };
  const flow = config.releaseFlows['main'];

  if (!flow) {
    throw new Error('Fixture config has no "main" flow');
  }

  flow['releaseBranch'] = releaseBranch;
  if (distTag !== undefined) {
    flow['distTag'] = distTag;
  }

  await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`);
}

async function setVersion(repo: Repo, version: string): Promise<void> {
  const pkgJsonPath = path.join(repo.dir, 'packages', 'app', 'package.json');
  const pkgJson = JSON.parse(await readFile(pkgJsonPath, 'utf8')) as Record<
    string,
    unknown
  >;

  await writeFile(
    pkgJsonPath,
    `${JSON.stringify({ ...pkgJson, version }, null, 2)}\n`,
  );
}

/** Drop `private` from a package and give it a dev dependency on another. */
async function makePublicWithDevDependency(
  repo: Repo,
  shortName: string,
  dependencyShortName: string,
): Promise<void> {
  const pkgJsonPath = path.join(
    repo.dir,
    'packages',
    shortName,
    'package.json',
  );
  const pkgJson = JSON.parse(await readFile(pkgJsonPath, 'utf8')) as Record<
    string,
    unknown
  >;
  delete pkgJson['private'];

  await writeFile(
    pkgJsonPath,
    `${JSON.stringify(
      {
        ...pkgJson,
        devDependencies: { [repo.packageName(dependencyShortName)]: '^1.0.0' },
      },
      null,
      2,
    )}\n`,
  );
}

async function commitAll(repo: Repo, message: string): Promise<void> {
  await repo.git(['add', '-A']);
  await repo.git(['commit', '-q', '-m', message]);
}

/** A repo whose `app` is on the registry at 2.0.0 under `latest`. */
async function createRepoWithLatest2(): Promise<Repo> {
  const repo = await createPublishRepo({
    packages: { app: { version: '2.0.0' } },
    flows: FLOWS,
    branch: 'main',
  });

  const result = await repo.run(['publish', '--yes']);
  expect(result.exitCode).toBe(0);

  return repo;
}

describe('publish — maintenance lines and the latest guard', () => {
  it("publishes under the stable flow's distTag and leaves latest alone", async () => {
    const repo = await createRepoWithLatest2();

    await repo.checkout('v1.x');
    await configureMaintenanceFlow(repo, 'v1.x', 'v1-lts');
    await setVersion(repo, '1.4.1');
    await commitAll(repo, 'v1.x maintenance line');

    const result = await repo.run(['publish', '--yes']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('v1-lts');

    const metadata = await fetchPackageMetadata(repo.packageName('app'));
    expect(metadata['dist-tags']).toEqual({
      latest: '2.0.0',
      'v1-lts': '1.4.1',
    });
  });

  it('refuses to move latest to a lower version and publishes nothing', async () => {
    const repo = await createRepoWithLatest2();

    await repo.checkout('v1.x');
    await configureMaintenanceFlow(repo, 'v1.x', undefined);
    await setVersion(repo, '1.4.1');
    await commitAll(repo, 'v1.x without a distTag');

    const result = await repo.run([
      'publish',
      '--yes',
      '--report-file',
      'report.json',
    ]);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Publish failed: Refusing to move the "latest" dist-tag to a lower version. Nothing was published.
        @vf-<scope>/app 1.4.1 (flow "main") — "latest" is 2.0.0
      Releasing an older line from a maintenance branch? Set "distTag" on the stable flow in that branch's .versionflow/config.json (e.g. "v1-lts"). See https://versionflow.github.io/versionflow/guides/backporting
      ",
        "stdout": "",
      }
    `);
    expect(await pathExists(path.join(repo.dir, 'report.json'))).toBe(false);

    const metadata = await fetchPackageMetadata(repo.packageName('app'));
    expect(Object.keys(metadata.versions)).toEqual(['2.0.0']);
    expect(metadata['dist-tags']).toEqual({ latest: '2.0.0' });
  });

  it('reports the guard in a dry run too', async () => {
    const repo = await createRepoWithLatest2();

    await repo.checkout('v1.x');
    await configureMaintenanceFlow(repo, 'v1.x', undefined);
    await setVersion(repo, '1.4.1');
    await commitAll(repo, 'v1.x without a distTag');

    const result = await repo.run([
      'publish',
      '--dry-run',
      '--report-file',
      'report.json',
    ]);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Publish failed: Refusing to move the "latest" dist-tag to a lower version. Nothing was published.
        @vf-<scope>/app 1.4.1 (flow "main") — "latest" is 2.0.0
      Releasing an older line from a maintenance branch? Set "distTag" on the stable flow in that branch's .versionflow/config.json (e.g. "v1-lts"). See https://versionflow.github.io/versionflow/guides/backporting
      ",
        "stdout": "",
      }
    `);
    expect(await pathExists(path.join(repo.dir, 'report.json'))).toBe(false);
  });

  it('reports the guard, not a dependency cycle between other packages, when both occur', async () => {
    const repo = await createPublishRepo({
      packages: {
        app: { version: '2.0.0' },
        ui: { version: '1.0.0', private: true },
        lib: { version: '1.0.0', private: true },
      },
      flows: {
        main: {
          type: 'stable',
          include: ['app', 'ui', 'lib'],
          releaseBranch: 'main',
        },
      },
      branch: 'main',
    });
    expect((await repo.run(['publish', '--yes'])).exitCode).toBe(0);

    await repo.checkout('v1.x');
    await configureMaintenanceFlow(repo, 'v1.x', undefined);
    await setVersion(repo, '1.4.1');
    // `ui` and `lib` become publishable and depend on each other.
    await makePublicWithDevDependency(repo, 'ui', 'lib');
    await makePublicWithDevDependency(repo, 'lib', 'ui');
    await commitAll(repo, 'v1.x without a distTag, with a cycle');

    const realRun = await repo.run([
      'publish',
      '--yes',
      '--report-file',
      'report.json',
    ]);

    expect(normalizeCliResult(realRun, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Publish failed: Refusing to move the "latest" dist-tag to a lower version. Nothing was published.
        @vf-<scope>/app 1.4.1 (flow "main") — "latest" is 2.0.0
      Releasing an older line from a maintenance branch? Set "distTag" on the stable flow in that branch's .versionflow/config.json (e.g. "v1-lts"). See https://versionflow.github.io/versionflow/guides/backporting
      ",
        "stdout": "",
      }
    `);
    expect(await pathExists(path.join(repo.dir, 'report.json'))).toBe(false);

    const dryRun = await repo.run([
      'publish',
      '--dry-run',
      '--report-file',
      'report.json',
    ]);

    expect(normalizeCliResult(dryRun, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Publish failed: Refusing to move the "latest" dist-tag to a lower version. Nothing was published.
        @vf-<scope>/app 1.4.1 (flow "main") — "latest" is 2.0.0
      Releasing an older line from a maintenance branch? Set "distTag" on the stable flow in that branch's .versionflow/config.json (e.g. "v1-lts"). See https://versionflow.github.io/versionflow/guides/backporting
      ",
        "stdout": "",
      }
    `);
    expect(await pathExists(path.join(repo.dir, 'report.json'))).toBe(false);

    // The cycle is real: with the guard satisfied, it is what fails.
    await configureMaintenanceFlow(repo, 'v1.x', 'v1-lts');
    await commitAll(repo, 'v1.x with a distTag');

    const withDistTag = await repo.run(['publish', '--dry-run']);

    expect(normalizeCliResult(withDistTag, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Publish failed: Circular dependency detected involving package "@vf-<scope>/ui" while ordering packages for publishing.
      ",
        "stdout": "",
      }
    `);
  });

  it('backports a fix to a maintenance branch end to end', async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '1.0.0' } },
      flows: FLOWS,
      branch: 'main',
    });

    // 1.x is released from main and its release commit tagged.
    expect((await repo.run(['publish', '--yes'])).exitCode).toBe(0);
    await repo.git(['tag', 'app@1.0.0']);

    // main moves on to 2.0.0.
    expect(
      (
        await repo.run([
          'changeset',
          '--packages',
          repo.packageName('app'),
          '--bump',
          'major',
          '--label',
          'Changes',
          '--message',
          'Breaking change',
        ])
      ).exitCode,
    ).toBe(0);
    await commitAll(repo, 'Add a breaking change');
    expect((await repo.run(['version'])).exitCode).toBe(0);
    await commitAll(repo, 'Release 2.0.0');
    expect((await repo.run(['publish', '--yes'])).exitCode).toBe(0);

    // A fix lands on main with its changeset.
    expect(
      (
        await repo.run([
          'changeset',
          '--packages',
          repo.packageName('app'),
          '--bump',
          'patch',
          '--label',
          'Changes',
          '--message',
          'Fix the bug',
        ])
      ).exitCode,
    ).toBe(0);
    await commitAll(repo, 'Fix the bug');
    const fixCommit = (await repo.git(['rev-parse', 'HEAD'])).trim();

    // The maintenance branch: cut from the 1.x release, its config edited in
    // one commit, the fix cherry-picked with its changeset.
    await repo.git(['checkout', '-q', '-b', 'v1.x', 'app@1.0.0']);
    await configureMaintenanceFlow(repo, 'v1.x', 'v1-lts');
    await commitAll(repo, 'Maintain 1.x on v1.x');
    await repo.git(['cherry-pick', fixCommit]);

    expect((await repo.run(['version'])).exitCode).toBe(0);
    expect(await repo.version('app')).toBe('1.0.1');
    expect(await repo.changelog('app')).toContain('Fix the bug');
    await commitAll(repo, 'Release 1.0.1');

    const result = await repo.run(['publish', '--yes']);

    expect(result.exitCode).toBe(0);
    const metadata = await fetchPackageMetadata(repo.packageName('app'));
    expect(metadata['dist-tags']).toEqual({
      latest: '2.0.0',
      'v1-lts': '1.0.1',
    });
  });
});
