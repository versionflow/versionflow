import { CLI_ENTRY } from '@versionflow/test-fixtures/cli';
import { load } from 'js-yaml';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';

import { addBareOrigin } from '../../src/action/add-bare-origin.js';
import { runActionDefinition } from '../../src/action/run-action-definition.js';
import { startGitHubStub } from '../../src/action/start-github-stub.js';
import { createPublishRepo } from '../../src/publish-repo.js';

const require = createRequire(import.meta.url);
const ACTION_ROOT = path.dirname(
  require.resolve('@versionflow/action/package.json'),
);

type Definition = {
  inputs: Record<string, unknown>;
  outputs: Record<string, { value: string }>;
  runs: { steps: { id: string; env: Record<string, string> }[] };
};

describe.each(['release-pr', 'publish'] as const)(
  'the %s definition',
  (name) => {
    it('passes every declared input to the step', async () => {
      const definition = load(
        await readFile(path.join(ACTION_ROOT, name, 'action.yml'), 'utf8'),
      ) as Definition;
      const [step] = definition.runs.steps;

      expect(step?.env).toEqual(
        Object.fromEntries(
          Object.keys(definition.inputs).map((input) => [
            `INPUT_${input.toUpperCase().replaceAll('-', '_')}`,
            `\${{ inputs.${input} }}`,
          ]),
        ),
      );
    });

    it('declares each output as the step output of the same name', async () => {
      const definition = load(
        await readFile(path.join(ACTION_ROOT, name, 'action.yml'), 'utf8'),
      ) as Definition;
      const [step] = definition.runs.steps;

      expect(
        Object.values(definition.outputs).map(({ value }) => value),
      ).toEqual(
        Object.keys(definition.outputs).map(
          (output) => `\${{ steps.${step?.id ?? ''}.outputs.${output} }}`,
        ),
      );
    });
  },
);

describe('the definitions', () => {
  it('release-pr runs the bundle beside its folder and writes every declared output', async () => {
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

    const result = await runActionDefinition('release-pr', {
      root: ACTION_ROOT,
      cwd: repo.dir,
      inputs: {
        token: 'test-token',
        cli: `node ${CLI_ENTRY}`,
        title: 'Ship it',
      },
      env: {
        GITHUB_API_URL: github.url,
        GITHUB_EVENT_NAME: 'push',
        GITHUB_REF_NAME: 'main',
      },
    });

    expect(result.exitCode, result.stdout).toBe(0);
    expect(result.outputs).toMatchObject({ state: 'created' });
    expect(Object.keys(result.outputs).sort()).toEqual(
      [...result.declaredOutputs].sort(),
    );
    expect(
      github.requests.find(
        ({ method, path }) =>
          method === 'POST' && path === '/repos/acme/widgets/pulls',
      )?.body,
    ).toMatchObject({ title: 'Ship it' });
  });

  it('publish runs the bundle beside its folder and writes every declared output', async () => {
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
    await addBareOrigin(repo);
    const github = await startGitHubStub();
    onTestFinished(() => github.stop());

    const result = await runActionDefinition('publish', {
      root: ACTION_ROOT,
      cwd: repo.dir,
      inputs: { token: 'test-token', cli: `node ${CLI_ENTRY}` },
      env: {
        GITHUB_API_URL: github.url,
        GITHUB_EVENT_NAME: 'push',
        GITHUB_REF_NAME: 'main',
      },
    });

    expect(result.exitCode, result.stdout).toBe(0);
    expect(result.outputs).toMatchObject({ published: 'true' });
    expect(Object.keys(result.outputs).sort()).toEqual(
      [...result.declaredOutputs].sort(),
    );
  });
});
