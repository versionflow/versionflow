import { toWorkspaceRelativePath } from '../to-workspace-relative-path.js';
import { describe, expect, test } from 'vitest';

import os from 'node:os';
import path from 'node:path';

// Deliberately not `process.cwd()`: the root is an argument, not ambient.
const ROOT = path.join(os.tmpdir(), 'ws');
const CONFIG_PATH = path.join(ROOT, '.versionflow', 'config.json');

describe('toWorkspaceRelativePath', () => {
  test('rewrites a path inside the workspace to a workspace-relative path', () => {
    expect(toWorkspaceRelativePath(CONFIG_PATH, ROOT)).toBe(
      path.join('.versionflow', 'config.json'),
    );
  });

  test('falls back to the absolute path when the path escapes the workspace', () => {
    const outside = path.resolve(ROOT, '..', 'elsewhere', 'file.json');

    expect(toWorkspaceRelativePath(outside, ROOT)).toBe(outside);
  });

  test('keeps the workspace root itself absolute', () => {
    expect(toWorkspaceRelativePath(ROOT, ROOT)).toBe(ROOT);
  });
});
