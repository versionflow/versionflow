import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { writeTextFile } from '../write-text-file.js';

describe('writeTextFile', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'write-text-file-'));
  });

  afterEach(async () => {
    await fs.rm(directory, { recursive: true, force: true });
  });

  test('writes the content as UTF-8 bytes', async () => {
    const file = path.join(directory, 'a.txt');

    await writeTextFile(file, 'é\nno trailing newline');

    expect(await fs.readFile(file)).toEqual(
      Buffer.from('é\nno trailing newline', 'utf-8'),
    );
  });

  test('rejects with ENOENT and creates nothing when the parent is missing', async () => {
    await expect(
      writeTextFile(path.join(directory, 'missing', 'a.txt'), 'x'),
    ).rejects.toMatchObject({ code: 'ENOENT' });

    expect(await fs.readdir(directory)).toEqual([]);
  });
});
