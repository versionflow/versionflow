import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { MINIMUM_VALID_CONFIG } from '../test-support/minimum-valid-config.js';
import { resolveConfigAndFlowStates } from '../resolve-config-and-flow-states.js';

describe('resolveConfigAndFlowStates', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'vf-config-'));
  });

  afterEach(async () => {
    await fs.rm(directory, { recursive: true, force: true });
  });

  async function writeConfig(config: unknown): Promise<void> {
    await fs.mkdir(path.join(directory, '.versionflow'), { recursive: true });
    await fs.writeFile(
      path.join(directory, '.versionflow', 'config.json'),
      JSON.stringify(config),
    );
  }

  async function writeNextState(text: string): Promise<string> {
    const stateFile = path.join(
      directory,
      '.versionflow',
      'next',
      'state.json',
    );
    await fs.mkdir(path.dirname(stateFile), { recursive: true });
    await fs.writeFile(stateFile, text);
    return stateFile;
  }

  test('names the path, relative to the workspace root, when the config is missing', async () => {
    expect(await resolveConfigAndFlowStates(directory)).toEqual({
      problems: {
        config: [
          {
            message:
              'Configuration file not found at ' +
              path.join('.versionflow', 'config.json'),
          },
        ],
        flowStates: {},
      },
    });
  });

  test('keys flow-state problems by the absolute path of the state file', async () => {
    await writeConfig(MINIMUM_VALID_CONFIG);
    const stateFile = await writeNextState('{');

    const result = await resolveConfigAndFlowStates(directory);

    expect('problems' in result).toBe(true);
    if (!('problems' in result)) return;
    expect(result.problems.config).toEqual([]);
    expect(Object.keys(result.problems.flowStates)).toEqual([stateFile]);
    expect(result.problems.flowStates[stateFile]).toHaveLength(1);
    expect(
      result.problems.flowStates[stateFile]?.[0]?.message.startsWith(
        'Flow state file is not a valid JSON: ',
      ),
    ).toBe(true);
  });

  test('returns the parsed state of a valid state file', async () => {
    await writeConfig(MINIMUM_VALID_CONFIG);
    const state = { stages: { next: { releasedChangesets: ['a.md'] } } };
    await writeNextState(JSON.stringify(state));

    expect(await resolveConfigAndFlowStates(directory)).toEqual({
      config: MINIMUM_VALID_CONFIG,
      flowStates: { next: state },
    });
  });

  test('keys the validation problems of a schema-invalid state file by its absolute path', async () => {
    await writeConfig(MINIMUM_VALID_CONFIG);
    const stateFile = await writeNextState('{"stages":"x"}');

    expect(await resolveConfigAndFlowStates(directory)).toEqual({
      problems: {
        config: [],
        flowStates: {
          [stateFile]: [
            {
              message: '"stages" must be an object, not a string',
              location: { kind: 'json', value: 'stages' },
            },
          ],
        },
      },
    });
  });

  test('returns the config and no flow states when no state file exists', async () => {
    await writeConfig(MINIMUM_VALID_CONFIG);

    expect(await resolveConfigAndFlowStates(directory)).toEqual({
      config: MINIMUM_VALID_CONFIG,
      flowStates: {},
    });
  });

  test('returns no state for a flow named like an Object property that has no state file', async () => {
    await writeConfig({
      releaseFlows: {
        constructor: {
          type: 'prerelease',
          stableReleaseBranch: 'main',
          prereleaseStages: {
            next: { tag: 'next', releaseBranch: 'next' },
          },
          include: ['some-package'],
        },
      },
    });

    const result = await resolveConfigAndFlowStates(directory);

    expect('flowStates' in result).toBe(true);
    if (!('flowStates' in result)) return;
    expect(result.flowStates['constructor']).toBeUndefined();
    expect(result.flowStates['toString']).toBeUndefined();
  });
});
