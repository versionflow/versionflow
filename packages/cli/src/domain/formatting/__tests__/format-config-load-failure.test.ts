import { describe, expect, test } from 'vitest';
import os from 'node:os';
import path from 'node:path';

import { formatConfigLoadFailure } from '../format-config-load-failure.js';
import { stripAnsi } from '../../../test-support/strip-ansi.js';

// Deliberately not `process.cwd()`: the root is an argument, not ambient.
const ROOT = path.join(os.tmpdir(), 'ws');
const CONFIG_ABSOLUTE_PATH = path.join(ROOT, '.versionflow', 'config.json');
const WEB_STATE = path.join(ROOT, '.versionflow', 'web', 'state.json');
const CORE_STATE = path.join(ROOT, '.versionflow', 'core', 'state.json');
const CONFIG_RELATIVE_PATH = path.join('.versionflow', 'config.json');
const WEB_STATE_RELATIVE_PATH = path.join('.versionflow', 'web', 'state.json');
const CORE_STATE_RELATIVE_PATH = path.join(
  '.versionflow',
  'core',
  'state.json',
);
const CONFIG_PROBLEM = { message: 'Config file is not a valid JSON' };
const STATE_PROBLEM = { message: 'Flow state file is not a valid JSON' };

describe('formatConfigLoadFailure', () => {
  test('not found: the fatal not-found message', () => {
    expect(
      formatConfigLoadFailure(
        { configAbsolutePath: CONFIG_ABSOLUTE_PATH, configNotFound: true },
        ROOT,
      ).map(stripAnsi),
    ).toEqual([
      `error  Configuration file not found at ${CONFIG_RELATIVE_PATH}. ` +
        'Run "versionflow init" to create one, ' +
        'or run versionflow from the repository root if it already exists.',
    ]);
  });

  test('config problems only: one config group', () => {
    expect(
      formatConfigLoadFailure(
        {
          configAbsolutePath: CONFIG_ABSOLUTE_PATH,
          problems: { config: [CONFIG_PROBLEM], flowStates: {} },
        },
        ROOT,
      ).map(stripAnsi),
    ).toEqual([
      `error  Encountered 1 problem(s) while resolving config in ${CONFIG_RELATIVE_PATH}:\n` +
        '  1. Config file is not a valid JSON\n',
    ]);
  });

  test('flow-state groups keep their discovery order, web before core', () => {
    expect(
      formatConfigLoadFailure(
        {
          configAbsolutePath: CONFIG_ABSOLUTE_PATH,
          problems: {
            config: [CONFIG_PROBLEM],
            flowStates: {
              [WEB_STATE]: [STATE_PROBLEM],
              [CORE_STATE]: [STATE_PROBLEM],
            },
          },
        },
        ROOT,
      ).map(stripAnsi),
    ).toEqual([
      `error  Encountered 1 problem(s) while resolving config in ${CONFIG_RELATIVE_PATH}:\n` +
        '  1. Config file is not a valid JSON\n',
      `error  Encountered 1 problem(s) while resolving release flow state in ${WEB_STATE_RELATIVE_PATH}:\n` +
        '  1. Flow state file is not a valid JSON\n',
      `error  Encountered 1 problem(s) while resolving release flow state in ${CORE_STATE_RELATIVE_PATH}:\n` +
        '  1. Flow state file is not a valid JSON\n',
    ]);
  });

  test('an empty config array and an empty flow-state entry print nothing', () => {
    expect(
      formatConfigLoadFailure(
        {
          configAbsolutePath: CONFIG_ABSOLUTE_PATH,
          problems: {
            config: [],
            flowStates: { [WEB_STATE]: [], [CORE_STATE]: [STATE_PROBLEM] },
          },
        },
        ROOT,
      ).map(stripAnsi),
    ).toEqual([
      `error  Encountered 1 problem(s) while resolving release flow state in ${CORE_STATE_RELATIVE_PATH}:\n` +
        '  1. Flow state file is not a valid JSON\n',
    ]);
  });
});
