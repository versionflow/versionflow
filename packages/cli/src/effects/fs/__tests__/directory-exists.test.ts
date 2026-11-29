import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { directoryExists } from '../directory-exists.js';

describe('directoryExists', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'directory-exists-'));
  });

  afterEach(async () => {
    await fs.rm(directory, { recursive: true, force: true });
  });

  test('is true for a directory', async () => {
    expect(await directoryExists(directory)).toBe(true);
  });

  test('is false for a file', async () => {
    const file = path.join(directory, 'a.txt');
    await fs.writeFile(file, 'x');

    expect(await directoryExists(file)).toBe(false);
  });

  test('is false for a missing path', async () => {
    expect(await directoryExists(path.join(directory, 'missing'))).toBe(false);
  });
});
