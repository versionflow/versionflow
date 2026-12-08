import { CLI_ENTRY } from '@versionflow/test-fixtures/cli';
import { runGit } from '@versionflow/test-fixtures/fixture';
import { describe, expect, it, onTestFinished } from 'vitest';

import { addBareOrigin } from '../../src/action/add-bare-origin.js';
import { runAction } from '../../src/action/run-action.js';
import { startGitHubStub } from '../../src/action/start-github-stub.js';
import { createPublishRepo } from '../../src/publish-repo.js';
import { publishedVersions } from '../../src/registry/published-versions.js';

describe('the built publish action', () => {
  it('publishes a versioned commit of the base branch and pushes its tag', async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      changesets: {
        stable: [
          {
            bumpType: 'minor',
            packages: ['app'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'main',
    });
    const versioned = await repo.run(['version']);
    expect(versioned.exitCode, versioned.stderr).toBe(0);
    await repo.git(['add', '-A']);
    await repo.git(['commit', '-q', '-m', 'release']);
    const origin = await addBareOrigin(repo);
    const github = await startGitHubStub();
    onTestFinished(() => github.stop());
    const head = await repo.git(['rev-parse', 'HEAD']);

    const result = await runAction('publish', {
      cwd: repo.dir,
      inputs: { token: 'test-token', cli: `node ${CLI_ENTRY}` },
      env: {
        GITHUB_API_URL: github.url,
        GITHUB_EVENT_NAME: 'push',
        GITHUB_REF_NAME: 'main',
      },
    });

    expect(result.exitCode, result.stdout).toBe(0);
    expect(result.outputs).toMatchObject({
      published: 'true',
      'published-commit': head,
    });
    const name = repo.packageName('app');
    expect(await publishedVersions(name)).toEqual(['1.1.0']);
    expect(await runGit(origin, ['rev-parse', `refs/tags/${name}@1.1.0`])).toBe(
      head,
    );
  });
});
