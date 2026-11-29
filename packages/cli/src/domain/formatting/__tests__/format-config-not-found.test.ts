import { describe, expect, test } from 'vitest';

import { formatConfigNotFound } from '../format-config-not-found.js';
import os from 'node:os';
import path from 'node:path';
import { stripAnsi } from '../../../test-support/strip-ansi.js';

describe('formatConfigNotFound', () => {
  test('names the workspace-relative path and suggests init', () => {
    // Deliberately not `process.cwd()`: the root is an argument, not ambient.
    const root = path.join(os.tmpdir(), 'ws');
    const configPath = path.join(root, '.versionflow', 'config.json');

    expect(stripAnsi(formatConfigNotFound(configPath, root))).toBe(
      `Configuration file not found at ${path.join('.versionflow', 'config.json')}. ` +
        'Run "versionflow init" to create one, ' +
        'or run versionflow from the repository root if it already exists.',
    );
  });
});
