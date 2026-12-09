import { CLI_ENTRY } from '@versionflow/test-fixtures/cli';
import { runGit } from '@versionflow/test-fixtures/fixture';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';

import { addBareOrigin } from '../../src/action/add-bare-origin.js';
import { runAction } from '../../src/action/run-action.js';
import { startGitHubStub } from '../../src/action/start-github-stub.js';
import { createPublishRepo } from '../../src/publish-repo.js';

const BRANCH = 'versionflow-release/main';

describe('the built release-pr action', () => {
  it('opens a release pull request once and leaves an up to date one alone', async () => {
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
    const origin = await addBareOrigin(repo);
    const github = await startGitHubStub();
    onTestFinished(() => github.stop());
    const cut = await repo.git(['rev-parse', 'HEAD']);
    const run = (date: string) =>
      runAction('release-pr', {
        cwd: repo.dir,
        inputs: { token: 'test-token', cli: `node ${CLI_ENTRY}` },
        env: {
          GITHUB_API_URL: github.url,
          GITHUB_EVENT_NAME: 'push',
          GITHUB_REF_NAME: 'main',
          GIT_AUTHOR_DATE: date,
          GIT_COMMITTER_DATE: date,
        },
      });

    const first = await run('2020-01-01T00:00:00Z');

    expect(first.exitCode, first.stdout).toBe(0);
    expect(first.outputs).toMatchObject({
      state: 'created',
      'has-releases': 'true',
    });
    expect(JSON.parse(first.outputs['packages'] ?? '')).toEqual([
      {
        name: repo.packageName('app'),
        flow: 'stable',
        currentVersion: '1.0.0',
        newVersion: '1.1.0',
      },
    ]);
    expect(
      github.requests.filter(
        ({ method, path }) =>
          method === 'POST' && path === '/repos/acme/widgets/pulls',
      ),
    ).toHaveLength(1);

    const released = await runGit(origin, ['rev-parse', BRANCH]);
    expect(await runGit(origin, ['rev-parse', `${BRANCH}^@`])).toBe(cut);
    expect(await runGit(origin, ['rev-parse', 'main'])).toBe(cut);
    expect(
      JSON.parse(
        await runGit(origin, ['show', `${BRANCH}:packages/app/package.json`]),
      ),
    ).toMatchObject({ version: '1.1.0' });
    expect(
      await runGit(origin, ['diff', '--name-status', 'main', BRANCH]),
    ).toBe(
      [
        'D\t.versionflow/stable/a.md',
        'A\tpackages/app/CHANGELOG.md',
        'M\tpackages/app/package.json',
      ].join('\n'),
    );

    // A new run starts from a fresh checkout of the same commit.
    await repo.git(['checkout', '-q', '-B', 'main', cut]);
    const second = await run('2021-01-01T00:00:00Z');

    expect(second.exitCode, second.stdout).toBe(0);
    expect(second.outputs).toMatchObject({ state: 'unchanged' });
    expect(await runGit(origin, ['rev-parse', BRANCH])).toBe(released);
    expect(github.pullRequests).toHaveLength(1);
  });

  it('prints every problem of the inputs and writes no outputs', async () => {
    const workspace = await mkdtemp(path.join(os.tmpdir(), 'vf-e2e-action-'));
    onTestFinished(() => rm(workspace, { recursive: true, force: true }));

    const result = await runAction('release-pr', {
      cwd: workspace,
      inputs: { token: '', freeze: 'maybe', cut: 'abc' },
      env: { GITHUB_EVENT_NAME: 'push', GITHUB_REF_NAME: 'main' },
    });

    expect(result).toEqual({
      exitCode: 1,
      outputs: {},
      stdout: [
        '`token` is empty.',
        '`freeze` must be `true` or `false`, got "maybe".',
        '`cut` must be a full 40-character commit sha, got "abc".',
        '`cut` requires `freeze: true`.',
        '',
      ].join('\n'),
    });
  });
});
