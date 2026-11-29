import {
  createPublishRepo,
  createUnreachableRegistryRepo,
} from '../../../src/publish-repo.js';
import { describe, expect, it } from 'vitest';
import { readFile, writeFile } from 'node:fs/promises';

import type { PackageManagerName } from '@versionflow/test-fixtures/fixture';
import { fetchPackageMetadata } from '../../../src/registry/fetch-package-metadata.js';
import { publishedVersions } from '../../../src/registry/published-versions.js';
import path from 'node:path';

/**
 * The definition of "this adapter works": every case here must hold for each
 * package manager in the list, with no change to the cases.
 */
const PACKAGE_MANAGERS: PackageManagerName[] = ['pnpm', 'npm', 'yarn'];

describe.each(PACKAGE_MANAGERS)('publish adapter — %s', (packageManager) => {
  it('publishes a package the registry then serves', async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      branch: 'main',
      packageManager,
    });

    const result = await repo.run(['publish', '--yes']);

    expect(result.exitCode).toBe(0);
    expect(await publishedVersions(repo.packageName('app'))).toContain('1.0.0');
  });

  it('treats an unpublished package as having no versions', async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      branch: 'main',
      packageManager,
    });

    expect(await publishedVersions(repo.packageName('app'))).toEqual([]);

    const dryRun = await repo.run(['publish', '--dry-run']);

    expect(dryRun.exitCode).toBe(0);
    expect(dryRun.stdout).not.toContain('Nothing to publish');
  });

  it('recognises an already-published version', async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      branch: 'main',
      packageManager,
    });

    const first = await repo.run(['publish', '--yes']);

    expect(first.exitCode).toBe(0);
    // Confirm the version actually landed before trusting the "nothing to
    // publish" message below — otherwise a broken publish that still prints
    // that message on the second run would pass for the wrong reason.
    expect(await publishedVersions(repo.packageName('app'))).toContain('1.0.0');

    const second = await repo.run(['publish', '--dry-run']);

    expect(second.stdout).toContain('Nothing to publish');
  });

  it('applies the requested dist tag', async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '2.0.0-next.0' } },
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
      packageManager,
    });

    await repo.checkout('release/next');
    const result = await repo.run(['publish', '--yes']);

    expect(result.exitCode).toBe(0);

    const metadata = await fetchPackageMetadata(repo.packageName('app'));

    expect(metadata['dist-tags']['next']).toBe('2.0.0-next.0');
  });

  it("reads the registry's latest dist-tag", async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '2.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      branch: 'main',
      packageManager,
    });

    expect((await repo.run(['publish', '--yes'])).exitCode).toBe(0);

    // A lower version under `latest` is only refused if the adapter reported
    // where `latest` points.
    const pkgJsonPath = path.join(repo.dir, 'packages', 'app', 'package.json');
    const pkgJson = JSON.parse(await readFile(pkgJsonPath, 'utf8')) as Record<
      string,
      unknown
    >;
    await writeFile(
      pkgJsonPath,
      JSON.stringify({ ...pkgJson, version: '1.0.0' }, null, 2),
    );

    const dryRun = await repo.run(['publish', '--dry-run']);

    expect(dryRun.exitCode).toBe(1);
    expect(dryRun.stderr).toContain('"latest" is 2.0.0');
  });

  it('surfaces a failing publish as a non-zero exit', async () => {
    const repo = await createUnreachableRegistryRepo({
      packages: { app: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      branch: 'main',
      packageManager,
    });

    const result = await repo.run(['publish', '--yes']);

    // Whether the CLI fails at the "which versions exist?" query or at the
    // publish step itself, either way it must not report success.
    expect(result.exitCode).not.toBe(0);
  });
});
