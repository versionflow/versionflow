import { afterEach, describe, expect, test, vi } from 'vitest';

import { setExitCode } from '../set-exit-code.js';

describe('setExitCode', () => {
  const originalExitCode = process.exitCode;

  afterEach(() => {
    process.exitCode = originalExitCode;
    vi.restoreAllMocks();
  });

  test('sets process.exitCode without exiting', () => {
    const spy = vi.spyOn(process, 'exit');

    setExitCode(1);

    expect(process.exitCode).toBe(1);
    expect(spy).not.toHaveBeenCalled();
  });
});
