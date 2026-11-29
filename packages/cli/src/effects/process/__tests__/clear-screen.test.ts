import { afterEach, describe, expect, test, vi } from 'vitest';

import { Console } from 'node:console';
import { Writable } from 'node:stream';
import { clearScreen } from '../clear-screen.js';

const CLEAR = ['\x1b[1;1H', '\x1b[0J'];

const ROWS = [
  { isTTY: true, term: 'xterm-256color', expected: CLEAR },
  { isTTY: true, term: 'dumb', expected: [] },
  { isTTY: true, term: undefined, expected: CLEAR },
  { isTTY: false, term: 'xterm-256color', expected: [] },
  { isTTY: false, term: 'dumb', expected: [] },
  { isTTY: false, term: undefined, expected: [] },
  { isTTY: undefined, term: 'xterm-256color', expected: [] },
  { isTTY: undefined, term: 'dumb', expected: [] },
  { isTTY: undefined, term: undefined, expected: [] },
];

/** What Node's own `console.clear()` writes to a stream like that stdout. */
function recordNodeConsoleClear(isTTY: boolean | undefined): string[] {
  const chunks: string[] = [];
  const stdout = new Writable({
    write(chunk: Buffer | string, _encoding, callback) {
      chunks.push(chunk.toString());
      callback();
    },
  });
  Object.defineProperty(stdout, 'isTTY', { value: isTTY, configurable: true });

  new Console({ stdout }).clear();

  return chunks;
}

describe('clearScreen', () => {
  const original = Object.getOwnPropertyDescriptor(process.stdout, 'isTTY');

  afterEach(() => {
    if (original) {
      Object.defineProperty(process.stdout, 'isTTY', original);
    } else {
      Reflect.deleteProperty(process.stdout, 'isTTY');
    }
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  test.each(ROWS)(
    'with isTTY $isTTY and TERM $term, writes what console.clear() writes',
    ({ isTTY, term, expected }) => {
      Object.defineProperty(process.stdout, 'isTTY', {
        value: isTTY,
        configurable: true,
      });
      vi.stubEnv('TERM', term);
      const spy = vi.spyOn(process.stdout, 'write').mockReturnValue(true);

      clearScreen();

      const written = spy.mock.calls.map(([chunk]) => chunk);
      expect(written).toEqual(expected);
      expect(written).toEqual(recordNodeConsoleClear(isTTY));
    },
  );
});
