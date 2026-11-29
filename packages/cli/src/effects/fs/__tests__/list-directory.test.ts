import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { listDirectory } from '../list-directory.js';

describe('listDirectory', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'list-directory-'));
  });

  afterEach(async () => {
    await fs.rm(directory, { recursive: true, force: true });
  });

  test('lists the names of files and subdirectories', async () => {
    await fs.writeFile(path.join(directory, 'a.md'), 'x');
    await fs.mkdir(path.join(directory, 'x.md'));

    expect((await listDirectory(directory)).sort()).toEqual(['a.md', 'x.md']);
  });

  test("rejects with Node's ENOENT for a missing directory", async () => {
    await expect(
      listDirectory(path.join(directory, 'missing')),
    ).rejects.toMatchObject({ code: 'ENOENT' });
  });
});
