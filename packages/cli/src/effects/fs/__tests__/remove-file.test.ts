import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { removeFile } from '../remove-file.js';

describe('removeFile', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'remove-file-'));
  });

  afterEach(async () => {
    await fs.rm(directory, { recursive: true, force: true });
  });

  test('removes the file', async () => {
    const file = path.join(directory, 'a.txt');
    await fs.writeFile(file, 'x');

    await removeFile(file);

    expect(await fs.readdir(directory)).toEqual([]);
  });

  test("rejects with Node's ENOENT error when the file is missing", async () => {
    const file = path.join(directory, 'missing.txt');

    await expect(removeFile(file)).rejects.toMatchObject({
      code: 'ENOENT',
      message: `ENOENT: no such file or directory, unlink '${file}'`,
    });
  });
});
