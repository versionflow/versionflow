import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { fileExists } from '../file-exists.js';

describe('fileExists', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'file-exists-'));
  });

  afterEach(async () => {
    await fs.rm(directory, { recursive: true, force: true });
  });

  test('is true for an existing readable file', async () => {
    const file = path.join(directory, 'a.txt');
    await fs.writeFile(file, 'x');

    expect(await fileExists(file)).toBe(true);
  });

  test('is false for a missing path', async () => {
    expect(await fileExists(path.join(directory, 'missing.txt'))).toBe(false);
  });

  test.skipIf(process.getuid?.() === 0)(
    'is false for an unreadable file',
    async () => {
      const file = path.join(directory, 'secret.txt');
      await fs.writeFile(file, 'x');
      await fs.chmod(file, 0o000);

      expect(await fileExists(file)).toBe(false);
    },
  );
});
