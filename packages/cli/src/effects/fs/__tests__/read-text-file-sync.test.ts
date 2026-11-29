import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { readTextFileSync } from '../read-text-file-sync.js';

describe('readTextFileSync', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await fs.mkdtemp(
      path.join(os.tmpdir(), 'read-text-file-sync-'),
    );
  });

  afterEach(async () => {
    await fs.rm(directory, { recursive: true, force: true });
  });

  test('returns the exact text, decoded as UTF-8', async () => {
    const file = path.join(directory, 'a.txt');
    await fs.writeFile(file, Buffer.from('é\nno trailing newline', 'utf-8'));

    expect(readTextFileSync(file)).toBe('é\nno trailing newline');
  });

  test("throws Node's ENOENT for a missing path", () => {
    let thrown: unknown;
    try {
      readTextFileSync(path.join(directory, 'missing.txt'));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toMatchObject({ code: 'ENOENT' });
  });
});
