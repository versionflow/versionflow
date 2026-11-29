import { afterEach, describe, expect, test } from 'vitest';

import { getTerminalRows } from '../get-terminal-rows.js';

describe('getTerminalRows', () => {
  const original = Object.getOwnPropertyDescriptor(process.stdout, 'rows');

  afterEach(() => {
    if (original) {
      Object.defineProperty(process.stdout, 'rows', original);
    } else {
      Reflect.deleteProperty(process.stdout, 'rows');
    }
  });

  test('returns the number of terminal rows', () => {
    Object.defineProperty(process.stdout, 'rows', {
      value: 40,
      configurable: true,
    });

    expect(getTerminalRows()).toBe(40);
  });
});
