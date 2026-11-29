import { describe, expect, it } from 'vitest';

import { UNREACHABLE_REGISTRY_URL } from '@versionflow/test-fixtures/fixture';
import type { FixtureFlows } from '@versionflow/test-fixtures/fixture';
import { appendFile } from 'node:fs/promises';
import {
  createPublishRepo,
  createUnreachableRegistryRepo,
} from '../../../src/publish-repo.js';
import { publishedVersions } from '../../../src/registry/published-versions.js';
import path from 'node:path';
import { readPublishReport } from '../../../src/read-publish-report.js';
import { SNAPSHOT_VERSION } from '../../../src/snapshot-version.js';
import { registryUrl } from '../../../src/registry/registry-url.js';

const FLOWS: FixtureFlows = {
  stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
};

describe('publish-snapshot — registry', () => {
  it('errors naming --registry when neither the flag nor the config sets one', async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '1.0.0' } },
      flows: FLOWS,
      branch: 'main',
    });

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      repo.packageName('app'),
      '--yes',
    ]);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('--registry');
    expect(await publishedVersions(repo.packageName('app'))).toEqual([]);
  });

  it('uses snapshot.registry from the config when no flag is given', async () => {
    const repo = await createUnreachableRegistryRepo({
      packages: { app: { version: '1.0.0' } },
      flows: FLOWS,
      snapshot: { registry: registryUrl() },
      branch: 'main',
    });
    await appendFile(
      path.join(repo.dir, '.npmrc'),
      `//${new URL(registryUrl()).host}/:_authToken=e2e\n`,
    );
    await repo.git(['commit', '-qam', 'authenticate']);

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      repo.packageName('app'),
      '--yes',
    ]);

    expect(result.exitCode).toBe(0);
    expect((await publishedVersions(repo.packageName('app')))[0]).toMatch(
      SNAPSHOT_VERSION,
    );
  });

  it('prefers --registry over snapshot.registry', async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '1.0.0' } },
      flows: FLOWS,
      snapshot: { registry: UNREACHABLE_REGISTRY_URL },
      branch: 'main',
    });

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      repo.packageName('app'),
      '--registry',
      registryUrl(),
      '--yes',
      '--report-file',
      'report.json',
    ]);

    expect(result.exitCode).toBe(0);
    expect((await publishedVersions(repo.packageName('app')))[0]).toMatch(
      SNAPSHOT_VERSION,
    );

    const report = await readPublishReport(path.join(repo.dir, 'report.json'));

    expect(report.packages.map((pkg) => pkg.registry)).toEqual([registryUrl()]);
  });

  it('shows and reports the registry with a trailing slash, as publish does', async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '1.0.0' } },
      flows: FLOWS,
      branch: 'main',
    });

    // `registryUrl()` ends in a slash; pass it without one.
    const typed = registryUrl().replace(/\/$/, '');

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      repo.packageName('app'),
      '--registry',
      typed,
      '--dry-run',
      '--report-file',
      'report.json',
    ]);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain(`Registry: ${registryUrl()}\n`);

    const report = await readPublishReport(path.join(repo.dir, 'report.json'));

    expect(report.packages.map((pkg) => pkg.registry)).toEqual([registryUrl()]);
  });

  // The fixture's scoped `@scope:registry=` line normally beats the generic
  // registry, so this is the case that proves the override mechanism holds.
  it.each(['pnpm', 'npm'] as const)(
    'overrides a scoped .npmrc registry and publishConfig.registry (%s)',
    async (packageManager) => {
      const repo = await createUnreachableRegistryRepo({
        packages: {
          app: {
            version: '1.0.0',
            deps: { ui: packageManager === 'pnpm' ? 'workspace:^' : '^1.0.0' },
            publishRegistry: UNREACHABLE_REGISTRY_URL,
          },
          ui: { version: '1.0.0' },
        },
        flows: {
          stable: {
            type: 'stable',
            include: ['app', 'ui'],
            releaseBranch: 'main',
          },
        },
        packageManager,
        branch: 'main',
      });
      await appendFile(
        path.join(repo.dir, '.npmrc'),
        `//${new URL(registryUrl()).host}/:_authToken=e2e\n`,
      );
      await repo.git(['commit', '-qam', 'authenticate']);

      const result = await repo.run([
        'publish-snapshot',
        '--packages',
        `${repo.packageName('app')},${repo.packageName('ui')}`,
        '--registry',
        registryUrl(),
        '--yes',
      ]);

      expect(result.exitCode, result.stderr).toBe(0);
      expect((await publishedVersions(repo.packageName('app')))[0]).toMatch(
        SNAPSHOT_VERSION,
      );
      expect((await publishedVersions(repo.packageName('ui')))[0]).toMatch(
        SNAPSHOT_VERSION,
      );
    },
  );
});
