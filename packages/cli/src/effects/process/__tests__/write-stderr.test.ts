import { afterEach, describe, expect, test, vi } from 'vitest';

import { writeStderr } from '../write-stderr.js';

describe('writeStderr', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('writes the text to stderr once, adding nothing', () => {
    const spy = vi.spyOn(process.stderr, 'write').mockReturnValue(true);

    writeStderr('a\n');

    expect(spy.mock.calls).toEqual([['a\n']]);
  });
});
