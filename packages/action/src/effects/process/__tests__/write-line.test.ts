import { afterEach, describe, expect, it, vi } from 'vitest';
import { writeLine } from '../write-line.js';

describe('writeLine', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes the text and a newline to stdout', () => {
    const write = vi
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);

    writeLine('Nothing to publish.');

    expect(write).toHaveBeenCalledExactlyOnceWith('Nothing to publish.\n');
  });
});
