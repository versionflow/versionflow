import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { loadConfig } from '../load-config.js';

describe('loadConfig', () => {
  let workspaceRoot: string;
  let configAbsolutePath: string;

  beforeEach(async () => {
    workspaceRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'load-config-'));
    configAbsolutePath = path.join(
      workspaceRoot,
      '.versionflow',
      'config.json',
    );
  });

  afterEach(async () => {
    await fs.rm(workspaceRoot, { recursive: true, force: true });
  });

  async function writeConfig(contents: string): Promise<void> {
    await fs.mkdir(path.dirname(configAbsolutePath), { recursive: true });
    await fs.writeFile(configAbsolutePath, contents);
  }

  test('a missing config is reported as not found, with its absolute path', async () => {
    expect(await loadConfig(workspaceRoot)).toEqual({
      configAbsolutePath,
      configNotFound: true,
    });
  });

  test('an unparseable config returns one config problem and no flow-state problems', async () => {
    await writeConfig('{');

    const loaded = await loadConfig(workspaceRoot);

    expect(loaded).toMatchObject({
      configAbsolutePath,
      problems: { flowStates: {} },
    });
    expect('problems' in loaded && loaded.problems.config).toHaveLength(1);
  });

  test('a valid stable config returns the config and no flow states', async () => {
    const config = {
      releaseFlows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
    };
    await writeConfig(JSON.stringify(config));

    expect(await loadConfig(workspaceRoot)).toEqual({
      config,
      flowStates: {},
    });
  });

  test('an unparseable flow-state file is keyed by its absolute path', async () => {
    await writeConfig(
      JSON.stringify({
        releaseFlows: {
          next: {
            type: 'prerelease',
            include: ['app'],
            stableReleaseBranch: 'main',
            prereleaseStages: { next: { tag: 'next', releaseBranch: 'next' } },
          },
        },
      }),
    );
    const stateAbsolutePath = path.join(
      workspaceRoot,
      '.versionflow',
      'next',
      'state.json',
    );
    await fs.mkdir(path.dirname(stateAbsolutePath), { recursive: true });
    await fs.writeFile(stateAbsolutePath, '{');

    const loaded = await loadConfig(workspaceRoot);

    expect(loaded).toMatchObject({
      configAbsolutePath,
      problems: { config: [] },
    });
    expect(
      'problems' in loaded && Object.keys(loaded.problems.flowStates),
    ).toEqual([stateAbsolutePath]);
    expect(
      'problems' in loaded && loaded.problems.flowStates[stateAbsolutePath],
    ).toHaveLength(1);
  });

  test("a config.json directory rejects with Node's EISDIR", async () => {
    await fs.mkdir(configAbsolutePath, { recursive: true });

    await expect(loadConfig(workspaceRoot)).rejects.toMatchObject({
      code: 'EISDIR',
    });
  });
});
