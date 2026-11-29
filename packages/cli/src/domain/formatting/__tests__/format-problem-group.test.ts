import { describe, expect, test } from 'vitest';

import { formatProblemGroup } from '../format-problem-group.js';
import os from 'node:os';
import path from 'node:path';
import { stripAnsi } from '../../../test-support/strip-ansi.js';

// Deliberately not `process.cwd()`: the root is an argument, not ambient.
const ROOT = path.join(os.tmpdir(), 'ws');
const CONFIG_PATH = path.join(ROOT, '.versionflow', 'config.json');

describe('formatProblemGroup', () => {
  test('heads the problems with their count, the activity and the file', () => {
    const output = stripAnsi(
      formatProblemGroup(
        {
          fileAbsolutePath: CONFIG_PATH,
          activity: 'resolving config',
          problems: [
            { message: 'Property is required' },
            {
              message: 'Invalid input',
              location: { kind: 'json', value: 'releaseFlows.main.type' },
            },
          ],
        },
        ROOT,
      ),
    );

    expect(output).toBe(
      [
        `error  Encountered 2 problem(s) while resolving config in ${path.join('.versionflow', 'config.json')}:`,
        '  1. Property is required',
        '  2. Invalid input at releaseFlows.main.type',
        '',
      ].join('\n'),
    );
  });
});
