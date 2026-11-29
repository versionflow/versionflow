import { describe, expect, it } from 'vitest';

import { createPublishRepo } from '../../../src/publish-repo.js';
import { fetchPackageMetadata } from '../../../src/registry/fetch-package-metadata.js';
import path from 'node:path';
import { readPublishReport } from '../../../src/read-publish-report.js';
import { SNAPSHOT_VERSION } from '../../../src/snapshot-version.js';
import { registryUrl } from '../../../src/registry/registry-url.js';

function createRepo() {
  return createPublishRepo({
    packages: { app: { version: '1.0.0' } },
    flows: {
      stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
    },
    branch: 'main',
  });
}

describe('publish-snapshot — report file', () => {
  it('reports every package as pending on a dry run and publishes nothing', async () => {
    const repo = await createRepo();

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      repo.packageName('app'),
      '--registry',
      registryUrl(),
      '--dry-run',
      '--report-file',
      'report.json',
    ]);

    expect(result.exitCode).toBe(0);

    const report = await readPublishReport(path.join(repo.dir, 'report.json'));

    expect(report.dryRun).toBe(true);
    expect(report.success).toBe(true);
    expect(report.packages).toEqual([
      {
        name: repo.packageName('app'),
        flow: expect.any(String) as string,
        version: expect.stringMatching(SNAPSHOT_VERSION) as string,
        tag: 'snapshot',
        registry: registryUrl(),
        outcome: 'pending',
      },
    ]);
    expect(
      Object.keys(
        (await fetchPackageMetadata(repo.packageName('app'))).versions,
      ),
    ).toEqual([]);
  });

  it('reports published on a real run', async () => {
    const repo = await createRepo();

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

    const report = await readPublishReport(path.join(repo.dir, 'report.json'));

    expect(report.success).toBe(true);
    expect(report.packages).toEqual([
      expect.objectContaining({
        name: repo.packageName('app'),
        version: expect.stringMatching(SNAPSHOT_VERSION) as string,
        tag: 'snapshot',
        outcome: 'published',
      }),
    ]);
    // Snapshots never tag, so the report has no tags section at all.
    expect(report).not.toHaveProperty('gitTags');
  });
});
