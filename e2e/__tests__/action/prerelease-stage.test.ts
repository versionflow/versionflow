import { CLI_ENTRY } from '@versionflow/test-fixtures/cli';
import { runGit } from '@versionflow/test-fixtures/fixture';
import { describe, expect, it, onTestFinished } from 'vitest';

import { addBareOrigin } from '../../src/action/add-bare-origin.js';
import { runAction } from '../../src/action/run-action.js';
import { startGitHubStub } from '../../src/action/start-github-stub.js';
import { createPublishRepo } from '../../src/publish-repo.js';
import { publishedVersions } from '../../src/registry/published-versions.js';

const BRANCH = 'versionflow-release/release/next';

describe('the built actions on a prerelease stage branch', () => {
  it('keeps a release pull request for a stage branch and releases each change once', async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '1.0.0' } },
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
      changesets: {
        main: [
          {
            bumpType: 'minor',
            packages: ['app'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'release/next',
    });
    const origin = await addBareOrigin(repo, 'release/next');
    const github = await startGitHubStub();
    onTestFinished(() => github.stop());
    const env = {
      GITHUB_API_URL: github.url,
      GITHUB_EVENT_NAME: 'push',
      GITHUB_REF_NAME: 'release/next',
    };
    const inputs = { token: 'test-token', cli: `node ${CLI_ENTRY}` };
    const run = () => runAction('release-pr', { cwd: repo.dir, inputs, env });

    const first = await run();

    expect(first.exitCode, first.stdout).toBe(0);
    expect(first.outputs).toMatchObject({
      state: 'created',
      'has-releases': 'true',
    });
    expect(JSON.parse(first.outputs['packages'] ?? '')).toEqual([
      {
        name: repo.packageName('app'),
        flow: 'main',
        currentVersion: '1.0.0',
        newVersion: '1.1.0-next.0',
      },
    ]);
    const pullRequestPost = github.requests.find(
      ({ method, path }) =>
        method === 'POST' && path === '/repos/acme/widgets/pulls',
    );
    expect(pullRequestPost?.body).toMatchObject({
      base: 'release/next',
      head: BRANCH,
    });
    // the changeset stays: the release commit only adds and modifies
    expect(
      await runGit(origin, ['diff', '--name-status', 'release/next', BRANCH]),
    ).toBe(
      [
        'A\t.versionflow/main/state.json',
        'A\tpackages/app/CHANGELOG.md',
        'M\tpackages/app/package.json',
      ].join('\n'),
    );

    // merge the release pull request: the stage branch moves to the release commit
    const released = await runGit(origin, ['rev-parse', BRANCH]);
    await runGit(origin, ['update-ref', 'refs/heads/release/next', released]);
    await repo.git(['fetch', '-q', 'origin']);
    await repo.git([
      'checkout',
      '-q',
      '-B',
      'release/next',
      'origin/release/next',
    ]);

    const published = await runAction('publish', {
      cwd: repo.dir,
      inputs,
      env,
    });

    expect(published.exitCode, published.stdout).toBe(0);
    expect(published.outputs).toMatchObject({ published: 'true' });
    expect(JSON.parse(published.outputs['published-packages'] ?? '')).toEqual([
      {
        name: repo.packageName('app'),
        version: '1.1.0-next.0',
        tag: 'next',
        flow: 'main',
      },
    ]);
    expect(await publishedVersions(repo.packageName('app'))).toEqual([
      '1.1.0-next.0',
    ]);

    const after = await run();

    expect(after.exitCode, after.stdout).toBe(0);
    expect(after.outputs).toMatchObject({ 'has-releases': 'false' });
    expect(['none', 'closed']).toContain(after.outputs['state']);
  });
});
