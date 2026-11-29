import { afterEach, describe, expect, test, vi } from 'vitest';

import { signalProcess } from '../signal-process.js';

describe('signalProcess', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('sends the signal to the process', () => {
    const spy = vi.spyOn(process, 'kill').mockImplementation(() => true);

    signalProcess(4242, 'SIGTERM');

    expect(spy).toHaveBeenCalledExactlyOnceWith(4242, 'SIGTERM');
  });

  test.each(['ESRCH', 'EPERM'])('ignores %s', (code) => {
    vi.spyOn(process, 'kill').mockImplementation(() => {
      throw Object.assign(new Error(code), { code });
    });

    expect(() => {
      signalProcess(4242, 'SIGKILL');
    }).not.toThrow();
  });
});
