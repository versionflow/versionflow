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

  test('returns the content decoded as UTF-8', async () => {
    const file = path.join(directory, 'a.txt');
    await fs.writeFile(file, Buffer.from('é\n', 'utf-8'));

    expect(await readTextFile(file)).toBe('é\n');
  });

  test("rejects with Node's ENOENT for a missing path", async () => {
    await expect(
      readTextFile(path.join(directory, 'missing.txt')),
    ).rejects.toMatchObject({ code: 'ENOENT' });
  });

  test("rejects with Node's EISDIR message for a directory", async () => {
    await expect(readTextFile(directory)).rejects.toThrow(
      'EISDIR: illegal operation on a directory, read',
    );
  });
});
