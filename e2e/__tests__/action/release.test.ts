import { CLI_ENTRY } from '@versionflow/test-fixtures/cli';
import { runGit } from '@versionflow/test-fixtures/fixture';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';

import { addBareOrigin } from '../../src/action/add-bare-origin.js';
import { runAction } from '../../src/action/run-action.js';
import { runActionDefinition } from '../../src/action/run-action-definition.js';
import { startGitHubStub } from '../../src/action/start-github-stub.js';
import { createPublishRepo } from '../../src/publish-repo.js';

const require = createRequire(import.meta.url);
const ACTION_ROOT = path.dirname(
  require.resolve('@versionflow/action/package.json'),
);
const PACKAGE_FILES = [
  'README.md',
  'output/SECURITY.md',
  'release-pr/action.yml',
  'publish/action.yml',
  'dist/release-pr.mjs',
  'dist/publish.mjs',
  'dist/release.mjs',
  'dist/THIRD-PARTY-LICENSES.txt',
];

describe('the built release entry', () => {
  it('releases the built action to the output repository, and the output runs on its own', async () => {
    const [server = '', workspace = '', clone = ''] = await Promise.all(
      ['server', 'workspace', 'consumer'].map(async (name) => {
        const directory = await mkdtemp(
          path.join(os.tmpdir(), `vf-e2e-${name}-`),
        );
        onTestFinished(() => rm(directory, { recursive: true, force: true }));
        return directory;
      }),
    );
    const output = path.join(server, 'versionflow', 'action.git');
    await mkdir(output, { recursive: true });
    await runGit(output, ['init', '--bare', '-q', '-b', 'main']);

    const packageDirectory = path.join(workspace, 'packages', 'action');
    await mkdir(packageDirectory, { recursive: true });
    await runGit(workspace, ['init', '-q', '-b', 'main']);
    await copyFile(
      path.join(ACTION_ROOT, '..', '..', 'LICENSE'),
      path.join(workspace, 'LICENSE'),
    );
    await writeFile(
      path.join(packageDirectory, 'package.json'),
      '{ "name": "@versionflow/action", "version": "1.0.0" }\n',
    );
    await runGit(workspace, ['add', '-A']);
    await runGit(workspace, ['commit', '-q', '-m', 'release']);
    await runGit(workspace, ['tag', '@versionflow/action@1.0.0']);
    for (const file of PACKAGE_FILES) {
      await mkdir(path.dirname(path.join(packageDirectory, file)), {
        recursive: true,
      });
      await copyFile(
        path.join(ACTION_ROOT, file),
        path.join(packageDirectory, file),
      );
    }
    await writeFile(
      path.join(packageDirectory, 'CHANGELOG.md'),
      '# @versionflow/action\n\n## 1.0.0\n',
    );

    const run = (inputs: Record<string, string>) =>
      runAction('release', {
        cwd: workspace,
        inputs: { 'output-repository': 'versionflow/action', ...inputs },
        env: {
          GITHUB_SERVER_URL: `file://${server}`,
          GITHUB_REPOSITORY: 'acme/widgets',
        },
      });

    // `plan` and the second `apply` leave `source-directory` at its default,
    // `source`, which does not exist in the workspace.
    const plan = await run({ mode: 'plan' });
    expect(plan.exitCode, plan.stdout).toBe(0);
    expect(plan.outputs).toMatchObject({ state: 'release', version: '1.0.0' });

    const applied = await run({
      mode: 'apply',
      token: 'test-token',
      'source-directory': '.',
    });
    expect(applied.exitCode, applied.stdout).toBe(0);
    expect(applied.stdout).not.toContain('test-token');
    expect(
      (await runGit(output, ['ls-tree', '-r', '--name-only', 'main'])).split(
        '\n',
      ),
    ).toEqual([
      'CHANGELOG.md',
      'LICENSE',
      'README.md',
      'SECURITY.md',
      'dist/THIRD-PARTY-LICENSES.txt',
      'dist/publish.mjs',
      'dist/release-pr.mjs',
      'publish/action.yml',
      'release-pr/action.yml',
    ]);
    expect(await runGit(output, ['rev-parse', 'v1.0.0'])).toBe(
      await runGit(output, ['rev-parse', 'main']),
    );
    expect(await runGit(output, ['rev-parse', 'v1'])).toBe(
      await runGit(output, ['rev-parse', 'main']),
    );

    await runGit(clone, [
      'clone',
      '-q',
      '--branch',
      'v1.0.0',
      `file://${output}`,
      '.',
    ]);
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
    await addBareOrigin(repo);
    const github = await startGitHubStub();
    onTestFinished(() => github.stop());
    const consumer = await runActionDefinition('release-pr', {
      root: clone,
      cwd: repo.dir,
      inputs: { token: 'test-token', cli: `node ${CLI_ENTRY}` },
      env: {
        GITHUB_API_URL: github.url,
        GITHUB_EVENT_NAME: 'push',
        GITHUB_REF_NAME: 'main',
      },
    });
    expect(consumer.exitCode, consumer.stdout).toBe(0);
    expect(consumer.outputs).toMatchObject({ state: 'created' });

    const again = await run({ mode: 'apply', token: 'test-token' });
    expect(again.exitCode, again.stdout).toBe(0);
    expect(again.outputs).toMatchObject({ state: 'released' });
    expect(await runGit(output, ['rev-list', '--count', 'main'])).toBe('1');
  });
});
