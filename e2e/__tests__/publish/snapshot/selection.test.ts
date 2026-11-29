import { describe, expect, it } from 'vitest';

import type { FixtureFlows } from '@versionflow/test-fixtures/fixture';
import { createPublishRepo } from '../../../src/publish-repo.js';
import { fetchPackageMetadata } from '../../../src/registry/fetch-package-metadata.js';
import { publishedVersions } from '../../../src/registry/published-versions.js';
import { SNAPSHOT_VERSION } from '../../../src/snapshot-version.js';
import { registryUrl } from '../../../src/registry/registry-url.js';

const FLOWS: FixtureFlows = {
  stable: {
    type: 'stable',
    include: ['app', 'ui', 'extra', 'service'],
    releaseBranch: 'main',
  },
};

function createRepo() {
  return createPublishRepo({
    packages: {
      app: { version: '1.0.0', deps: { ui: 'workspace:^' } },
      ui: { version: '1.0.0' },
      extra: { version: '1.0.0' },
      service: { version: '1.0.0', private: true },
    },
    flows: FLOWS,
    branch: 'main',
  });
}

describe('publish-snapshot — selection', () => {
  it('publishes the selected packages at one shared version, pinning internal deps', async () => {
    const repo = await createRepo();

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      `${repo.packageName('app')},${repo.packageName('ui')}`,
      '--registry',
      registryUrl(),
      '--yes',
    ]);

    expect(result.exitCode).toBe(0);

    const app = await fetchPackageMetadata(repo.packageName('app'));
    const [version] = await publishedVersions(repo.packageName('ui'));

    if (version === undefined) {
      throw new Error('ui has no published version');
    }
    expect(version).toMatch(SNAPSHOT_VERSION);
    expect(Object.keys(app.versions)).toEqual([version]);

    const published = app.versions[version] as {
      dependencies: Record<string, string>;
    };

    expect(published.dependencies[repo.packageName('ui')]).toBe(version);
    expect(await publishedVersions(repo.packageName('extra'))).toEqual([]);
  });

  it('leaves a dependency outside the selection at its local version range', async () => {
    const repo = await createRepo();

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      repo.packageName('app'),
      '--registry',
      registryUrl(),
      '--yes',
    ]);

    expect(result.exitCode).toBe(0);

    const app = await fetchPackageMetadata(repo.packageName('app'));
    const [version] = Object.keys(app.versions);

    if (version === undefined) {
      throw new Error('app has no published version');
    }
    expect(version).toMatch(SNAPSHOT_VERSION);
    expect(
      (
        app.versions[version] as {
          dependencies: Record<string, string>;
        }
      ).dependencies[repo.packageName('ui')],
    ).toBe('^1.0.0');
    expect(await publishedVersions(repo.packageName('ui'))).toEqual([]);
  });

  it('rejects a private package and publishes nothing', async () => {
    const repo = await createRepo();

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      `${repo.packageName('app')},${repo.packageName('service')}`,
      '--registry',
      registryUrl(),
      '--yes',
    ]);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(repo.packageName('service'));
    expect(await publishedVersions(repo.packageName('app'))).toEqual([]);
  });

  it('rejects an unknown package name and publishes nothing', async () => {
    const repo = await createRepo();

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      `${repo.packageName('app')},does-not-exist`,
      '--registry',
      registryUrl(),
      '--yes',
    ]);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('does-not-exist');
    expect(await publishedVersions(repo.packageName('app'))).toEqual([]);
  });

  it('works from a feature branch', async () => {
    const repo = await createRepo();

    await repo.checkout('feat/x');

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      repo.packageName('extra'),
      '--registry',
      registryUrl(),
      '--yes',
    ]);

    expect(result.exitCode).toBe(0);
    expect((await publishedVersions(repo.packageName('extra')))[0]).toMatch(
      SNAPSHOT_VERSION,
    );
  });
});
