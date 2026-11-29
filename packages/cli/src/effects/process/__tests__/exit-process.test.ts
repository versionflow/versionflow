import { afterEach, describe, expect, test, vi } from 'vitest';

import { exitProcess } from '../exit-process.js';
import { ProcessExit } from '../../../test-support/process-exit.js';

describe('exitProcess', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('exits the process with the given code', () => {
    const spy = vi.spyOn(process, 'exit').mockImplementation((code) => {
      throw new ProcessExit(code);
    });

    expect(() => {
      exitProcess(3);
    }).toThrow(new ProcessExit(3));

    expect(spy).toHaveBeenCalledExactlyOnceWith(3);
  });
});
