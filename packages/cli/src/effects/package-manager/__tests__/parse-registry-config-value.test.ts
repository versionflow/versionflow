import { describe, expect, test } from 'vitest';

import { parseRegistryConfigValue } from '../parse-registry-config-value.js';

describe('parseRegistryConfigValue', () => {
  test('returns the configured registry URL', () => {
    expect(
      parseRegistryConfigValue({
        stdout: 'http://localhost:4873/\n',
        exitCode: 0,
      }),
    ).toBe('http://localhost:4873/');
  });

  test('treats the literal "undefined" printed for an unset key as unset', () => {
    expect(
      parseRegistryConfigValue({ stdout: 'undefined\n', exitCode: 0 }),
    ).toBeUndefined();
  });

  test('treats empty output as unset', () => {
    expect(
      parseRegistryConfigValue({ stdout: '   \n', exitCode: 0 }),
    ).toBeUndefined();
  });

  test('treats a lookup ended by a signal as a failed one', () => {
    expect(
      parseRegistryConfigValue({ stdout: 'https://partial', exitCode: null }),
    ).toBeUndefined();
  });

  test('treats a failed lookup as unset rather than an error', () => {
    expect(
      parseRegistryConfigValue({ stdout: 'anything', exitCode: 1 }),
    ).toBeUndefined();
  });
});
