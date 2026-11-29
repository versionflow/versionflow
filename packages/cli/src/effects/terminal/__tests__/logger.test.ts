import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import type { MockInstance } from 'vitest';
import { logger } from '../logger.js';

describe('logger', () => {
  let stdout: MockInstance<typeof process.stdout.write>;
  let stderr: MockInstance<typeof process.stderr.write>;

  beforeEach(() => {
    stdout = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('info writes the message and a newline to stdout in one call', () => {
    logger.info('x');

    expect(stdout.mock.calls).toEqual([['x\n']]);
    expect(stderr).not.toHaveBeenCalled();
  });

  test('error writes the message and a newline to stderr in one call', () => {
    logger.error('y');

    expect(stderr.mock.calls).toEqual([['y\n']]);
    expect(stdout).not.toHaveBeenCalled();
  });
});
