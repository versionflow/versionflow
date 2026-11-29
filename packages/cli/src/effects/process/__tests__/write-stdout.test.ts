import { afterEach, describe, expect, test, vi } from 'vitest';

import { writeStdout } from '../write-stdout.js';

describe('writeStdout', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('writes the text to stdout once, adding nothing', () => {
    const spy = vi.spyOn(process.stdout, 'write').mockReturnValue(true);

    writeStdout('a\n');

    expect(spy.mock.calls).toEqual([['a\n']]);
  });
});
