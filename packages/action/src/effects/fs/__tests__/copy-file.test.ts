import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { copyFile } from '../copy-file.js';

describe('copyFile', () => {
  let directory = '';

  beforeEach(() => {
    directory = mkdtempSync(path.join(tmpdir(), 'copy-file-'));
  });

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it('copies the file and creates the folders of the target', () => {
    const from = path.join(directory, 'a.txt');
    const to = path.join(directory, 'one', 'two', 'b.txt');
    writeFileSync(from, 'contents');

    copyFile(from, to);

    expect(readFileSync(to, 'utf-8')).toBe('contents');
    expect(readFileSync(from, 'utf-8')).toBe('contents');
  });

  it('throws when the file does not exist', () => {
    expect(() => {
      copyFile(
        path.join(directory, 'missing.txt'),
        path.join(directory, 'b.txt'),
      );
    }).toThrow(/ENOENT/);
  });
});
