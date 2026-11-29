import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { makeDirectory } from '../make-directory.js';

describe('makeDirectory', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'make-directory-'));
  });

  afterEach(async () => {
    await fs.rm(directory, { recursive: true, force: true });
  });

  test('creates nested directories, and resolves when they exist', async () => {
    const nested = path.join(directory, 'a', 'b', 'c');

    await makeDirectory(nested);
    expect((await fs.stat(nested)).isDirectory()).toBe(true);

    await expect(makeDirectory(nested)).resolves.toBeUndefined();
  });
});
