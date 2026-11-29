import { describe, expect, test } from 'vitest';
import fs from 'node:fs/promises';
import { isFileNotFoundError } from '../is-file-not-found-error.js';
import os from 'node:os';
import path from 'node:path';

describe('isFileNotFoundError', () => {
  test('is true for the error of reading a missing file', async () => {
    const error: unknown = await fs
      .readFile(path.join(os.tmpdir(), 'versionflow-no-such-file'))
      .catch((caught: unknown) => caught);

    expect(isFileNotFoundError(error)).toBe(true);
  });

  test('is false for another file system error', async () => {
    const error: unknown = await fs
      .readFile(os.tmpdir())
      .catch((caught: unknown) => caught);

    expect(isFileNotFoundError(error)).toBe(false);
  });

  test('is false for a value that is not an error', () => {
    expect(isFileNotFoundError({ code: 'ENOENT' })).toBe(false);
  });
});
