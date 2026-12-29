import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeTemporaryDirectory } from '../make-temporary-directory.js';

describe('makeTemporaryDirectory', () => {
  let parent = '';

  beforeEach(() => {
    parent = mkdtempSync(path.join(tmpdir(), 'make-temporary-directory-'));
  });

  afterEach(() => {
    rmSync(parent, { recursive: true, force: true });
  });

  it('creates a new empty directory under the parent each time', () => {
    const first = makeTemporaryDirectory(parent);
    const second = makeTemporaryDirectory(parent);

    expect(path.dirname(first)).toBe(parent);
    expect(path.dirname(second)).toBe(parent);
    expect(first).not.toBe(second);
    expect(statSync(first).isDirectory()).toBe(true);
    expect(readdirSync(first)).toEqual([]);
  });

  it('throws for an empty parent', () => {
    expect(() => makeTemporaryDirectory('')).toThrow(
      'The parent directory is not set.',
    );
  });
});
