import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readJsonFile } from '../read-json-file.js';

describe('readJsonFile', () => {
  let directory = '';

  beforeEach(() => {
    directory = mkdtempSync(path.join(tmpdir(), 'read-json-file-'));
  });

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it('parses the file', () => {
    const file = path.join(directory, 'event.json');
    writeFileSync(file, '{"action":"closed","number":7}');

    expect(readJsonFile(file)).toEqual({ action: 'closed', number: 7 });
  });

  it('throws for a missing file', () => {
    expect(() => readJsonFile(path.join(directory, 'missing.json'))).toThrow(
      /ENOENT/,
    );
  });

  it('throws for a file that is not JSON', () => {
    const file = path.join(directory, 'event.json');
    writeFileSync(file, 'not json');

    expect(() => readJsonFile(file)).toThrow(SyntaxError);
  });
});
