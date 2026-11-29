import { describe, expect, test } from 'vitest';

import { formatFatalError } from '../format-fatal-error.js';
import os from 'node:os';
import path from 'node:path';
import { stripAnsi } from '../../../test-support/strip-ansi.js';

// Deliberately not `process.cwd()`: the root is an argument, not ambient.
const ROOT = path.join(os.tmpdir(), 'ws');

describe('formatFatalError', () => {
  test('a problem with no location is the label and the message', () => {
    expect(stripAnsi(formatFatalError({ message: 'm' }, ROOT))).toBe(
      'error  m',
    );
  });

  test('a json location is appended after "at"', () => {
    const problem = {
      message: 'm',
      location: { kind: 'json', value: 'releaseFlows' },
    } as const;

    expect(stripAnsi(formatFatalError(problem, ROOT))).toBe(
      'error  m at releaseFlows',
    );
  });

  test('a file inside the root is shown relative to it', () => {
    const configPath = path.join(ROOT, '.versionflow', 'config.json');
    const problem = {
      message: 'm',
      location: { kind: 'file', value: configPath },
    } as const;

    expect(stripAnsi(formatFatalError(problem, ROOT))).toBe(
      `error  m in ${path.join('.versionflow', 'config.json')}`,
    );
  });

  test('a file outside the root keeps its absolute path', () => {
    const outside = path.join(os.tmpdir(), 'other', 'config.json');
    const problem = {
      message: 'm',
      location: { kind: 'file', value: outside },
    } as const;

    expect(stripAnsi(formatFatalError(problem, ROOT))).toBe(
      `error  m in ${outside}`,
    );
  });
});
