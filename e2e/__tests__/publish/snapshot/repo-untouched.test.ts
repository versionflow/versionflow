import { describe, expect, it } from 'vitest';

import type { Repo } from '@versionflow/test-fixtures/repo';
import { createPublishRepo } from '../../../src/publish-repo.js';
import { failPublishOf } from '../../../src/fail-publish-of.js';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { registryUrl } from '../../../src/registry/registry-url.js';

function createRepoWithChangeset() {
  return createPublishRepo({
    packages: {
      app: { version: '1.0.0', deps: { ui: 'workspace:^' } },
      ui: { version: '1.0.0' },
    },
    flows: {
      stable: { type: 'stable', include: ['app', 'ui'], releaseBranch: 'main' },
    },
    changesets: {
      stable: [
        {
          packages: ['app'],
          bumpType: 'minor',
          changelogCategoryLabel: 'Added',
        },
      ],
    },
    branch: 'main',
  });
}

async function reportPath(): Promise<string> {
  return path.join(
    await mkdtemp(path.join(os.tmpdir(), 'vf-e2e-report-')),
    'report.json',
  );
}

async function runSnapshot(repo: Repo) {
  return repo.run([
    'publish-snapshot',
    '--packages',
    `${repo.packageName('app')},${repo.packageName('ui')}`,
    '--registry',
    registryUrl(),
    '--yes',
    '--report-file',
    await reportPath(),
  ]);
}

describe('publish-snapshot — repo untouched', () => {
  it.each([
    { outcome: 'a successful run', exitCode: 0, breakApp: false },
    { outcome: 'a failing run', exitCode: 1, breakApp: true },
  ])('leaves the tree and git state alone after $outcome', async (scenario) => {
    const repo = await createRepoWithChangeset();

    if (scenario.breakApp) {
      await failPublishOf(repo, 'app');
    }

    const treeBefore = await repo.snapshot();

    expect(await repo.git(['status', '--porcelain'])).toBe('');

    const result = await runSnapshot(repo);

    expect(result.exitCode).toBe(scenario.exitCode);
    expect(await repo.snapshot()).toEqual(treeBefore);
    expect(await repo.git(['status', '--porcelain'])).toBe('');
    // A snapshot never creates git tags.
    expect(await repo.git(['tag', '--list'])).toBe('');
    expect(await repo.changesets('stable')).toEqual(['a.md']);
  });
});
