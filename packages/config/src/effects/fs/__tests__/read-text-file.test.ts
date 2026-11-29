import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { readTextFile } from '../read-text-file.js';

describe('readTextFile', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'read-text-file-'));
  });

  afterEach(async () => {
    await fs.rm(directory, { recursive: true, force: true });
  });

  test('returns the file content as UTF-8 text', async () => {
    const file = path.join(directory, 'a.txt');
    await fs.writeFile(file, 'héllo');

    expect(await readTextFile(file)).toBe('héllo');
  });
});
