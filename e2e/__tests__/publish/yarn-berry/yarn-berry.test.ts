import { describe, expect, it } from 'vitest';
import {
  createPublishRepo,
  createUnreachableRegistryRepo,
} from '../../../src/publish-repo.js';

import type { FixtureFlows } from '@versionflow/test-fixtures/fixture';
import { SNAPSHOT_VERSION } from '../../../src/snapshot-version.js';
import { UNREACHABLE_REGISTRY_URL } from '@versionflow/test-fixtures/fixture';
import { appendFile } from 'node:fs/promises';
import { fetchPackageMetadata } from '../../../src/registry/fetch-package-metadata.js';
import path from 'node:path';
import { readPublishReport } from '../../../src/read-publish-report.js';
import { registryUrl } from '../../../src/registry/registry-url.js';

/**
 * Yarn Berry specifics the adapter contract does not reach: `workspace:`
 * ranges written by `version` and rewritten by `yarn npm publish`, and the
 * `YARN_*` + `publishConfig.registry` registry override behind
 * `publish-snapshot`.
 */
const FLOWS: FixtureFlows = {
  stable: { type: 'stable', include: ['app', 'ui'], releaseBranch: 'main' },
};

type PublishedManifest = { dependencies?: Record<string, string> };

async function publishedManifest(
  packageName: string,
  version: string,
): Promise<PublishedManifest> {
  const metadata = await fetchPackageMetadata(packageName);

  return metadata.versions[version] as PublishedManifest;
}

describe('publish — Yarn Berry', () => {
  it('versions and publishes a workspace:^ dependent, rewriting the range', async () => {
    const repo = await createPublishRepo({
      packages: {
        app: { version: '1.0.0', deps: { ui: 'workspace:^' } },
        ui: { version: '1.0.0' },
      },
      flows: FLOWS,
      changesets: {
        stable: [
          {
            bumpType: 'minor',
            packages: ['ui'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'main',
      packageManager: 'yarn',
    });

    const version = await repo.run(['version']);

    expect(version.exitCode, version.stderr).toBe(0);
    expect(await repo.version('ui')).toBe('1.1.0');
    expect(await repo.version('app')).toBe('1.0.1');

    const publish = await repo.run([
      'publish',
      '--yes',
      '--report-file',
      'report.json',
    ]);

    expect(publish.exitCode, publish.stderr).toBe(0);

    const app = await publishedManifest(repo.packageName('app'), '1.0.1');

    expect(app.dependencies?.[repo.packageName('ui')]).toBe('^1.1.0');

    const report = await readPublishReport(path.join(repo.dir, 'report.json'));

    // Read back through `yarn config get npmRegistryServer`, i.e. from the
    // fixture's `.yarnrc.yml`, which has no `.npmrc` for npm to read.
    expect(report.packages.map((pkg) => pkg.registry)).toEqual([
      registryUrl(),
      registryUrl(),
    ]);

    const rerun = await repo.run(['publish', '--dry-run']);

    expect(rerun.stdout).toContain('Nothing to publish');
  });

  it('publishes a range that version rewrote without a fresh yarn install', async () => {
    const repo = await createPublishRepo({
      packages: {
        app: { version: '1.0.0', deps: { ui: 'workspace:^1.0.0' } },
        ui: { version: '1.0.0' },
      },
      flows: FLOWS,
      changesets: {
        stable: [
          {
            bumpType: 'major',
            packages: ['ui'],
            changelogCategoryLabel: 'Breaking',
          },
        ],
      },
      branch: 'main',
      packageManager: 'yarn',
    });

    expect((await repo.run(['version'])).exitCode).toBe(0);
    expect((await repo.pkgJson('app'))['dependencies']).toMatchObject({
      [repo.packageName('ui')]: 'workspace:^2.0.0',
    });

    const publish = await repo.run(['publish', '--yes']);

    expect(publish.exitCode, publish.stderr).toBe(0);

    const app = await publishedManifest(repo.packageName('app'), '1.0.1');

    expect(app.dependencies?.[repo.packageName('ui')]).toBe('^2.0.0');
  });

  it('publish-snapshot --registry beats a scope publish registry and publishConfig.registry', async () => {
    const repo = await createUnreachableRegistryRepo({
      packages: {
        app: {
          version: '1.0.0',
          deps: { ui: 'workspace:^' },
          publishRegistry: UNREACHABLE_REGISTRY_URL,
        },
        ui: { version: '1.0.0' },
      },
      flows: FLOWS,
      branch: 'main',
      packageManager: 'yarn',
    });
    const scope = repo.packageName('app').split('/')[0] ?? '';
    // A scope publish registry outranks the YARN_* override environment, so
    // only the snapshot's own publishConfig.registry can get past it.
    await appendFile(
      path.join(repo.dir, '.yarnrc.yml'),
      `npmScopes:\n  ${scope.slice(1)}:\n    npmPublishRegistry: "${UNREACHABLE_REGISTRY_URL}"\n`,
    );
    await repo.git(['commit', '-qam', 'scope registry']);

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      `${repo.packageName('app')},${repo.packageName('ui')}`,
      '--registry',
      registryUrl(),
      '--tag',
      'pr-1',
      '--yes',
    ]);

    expect(result.exitCode, result.stderr).toBe(0);

    const metadata = await fetchPackageMetadata(repo.packageName('app'));
    const [snapshotVersion] = Object.keys(metadata.versions);

    expect(snapshotVersion).toMatch(SNAPSHOT_VERSION);
    expect(metadata['dist-tags']['pr-1']).toBe(snapshotVersion);
    expect(
      (await publishedManifest(repo.packageName('app'), snapshotVersion ?? ''))
        .dependencies?.[repo.packageName('ui')],
    ).toBe(snapshotVersion);
  });
});
