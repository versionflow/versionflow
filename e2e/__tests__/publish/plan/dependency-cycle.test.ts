import path from 'node:path';
import { describe, expect, it } from 'vitest';

import type { Repo } from '@versionflow/test-fixtures/repo';
import { normalizeCliResult } from '../../../src/normalize-cli-result.js';
import { pathExists } from '../../../src/path-exists.js';
import { createPublishRepo } from '../../../src/publish-repo.js';
import { publishedVersions } from '../../../src/registry/published-versions.js';
import { registryUrl } from '../../../src/registry/registry-url.js';

/** `app` and `ui` depend on each other through dev dependencies. */
function createCycleRepo(): Promise<Repo> {
  return createPublishRepo({
    packages: {
      app: { version: '1.0.0', devDeps: { ui: '^1.0.0' } },
      ui: { version: '1.0.0', devDeps: { app: '^1.0.0' } },
    },
    flows: {
      stable: {
        type: 'stable',
        include: ['app', 'ui'],
        releaseBranch: 'main',
      },
    },
    branch: 'main',
  });
}

async function expectNothingPublished(repo: Repo): Promise<void> {
  for (const shortName of ['app', 'ui']) {
    expect(await publishedVersions(repo.packageName(shortName))).toEqual([]);
  }
}

describe('publish — dependency cycles', () => {
  it('fails a real run before anything is published, and writes no report file', async () => {
    const repo = await createCycleRepo();

    const result = await repo.run([
      'publish',
      '--yes',
      '--report-file',
      'report.json',
    ]);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Publish failed: Circular dependency detected involving package "@vf-<scope>/app" while ordering packages for publishing.
      ",
        "stdout": "",
      }
    `);
    expect(await pathExists(path.join(repo.dir, 'report.json'))).toBe(false);
    await expectNothingPublished(repo);
  });

  it('fails --dry-run on a dev-dependency cycle between packages to publish', async () => {
    const repo = await createCycleRepo();

    // A dry run must fail wherever the real run would.
    const result = await repo.run([
      'publish',
      '--dry-run',
      '--report-file',
      'report.json',
    ]);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Publish failed: Circular dependency detected involving package "@vf-<scope>/app" while ordering packages for publishing.
      ",
        "stdout": "",
      }
    `);
    expect(await pathExists(path.join(repo.dir, 'report.json'))).toBe(false);
  });
});

describe('publish-snapshot — dependency cycles', () => {
  it('fails a real run before anything is published, and writes no report file', async () => {
    const repo = await createCycleRepo();

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      `${repo.packageName('app')},${repo.packageName('ui')}`,
      '--registry',
      registryUrl(),
      '--yes',
      '--report-file',
      'report.json',
    ]);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Snapshot publish failed: Circular dependency detected involving package "@vf-<scope>/app" while ordering packages for publishing.
      ",
        "stdout": "",
      }
    `);
    expect(await pathExists(path.join(repo.dir, 'report.json'))).toBe(false);
    await expectNothingPublished(repo);
  });

  it('fails --dry-run the same way', async () => {
    const repo = await createCycleRepo();

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      `${repo.packageName('app')},${repo.packageName('ui')}`,
      '--registry',
      registryUrl(),
      '--dry-run',
      '--report-file',
      'report.json',
    ]);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Snapshot publish failed: Circular dependency detected involving package "@vf-<scope>/app" while ordering packages for publishing.
      ",
        "stdout": "",
      }
    `);
    expect(await pathExists(path.join(repo.dir, 'report.json'))).toBe(false);
  });
});
