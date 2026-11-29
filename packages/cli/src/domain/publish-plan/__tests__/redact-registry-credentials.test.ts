import { describe, expect, test } from 'vitest';

import { redactRegistryCredentials } from '../redact-registry-credentials.js';

describe('redactRegistryCredentials', () => {
  test.each([
    [
      'https://user:secret@registry.example.test/',
      'https://registry.example.test/',
    ],
    ['https://user@registry.example.test/', 'https://registry.example.test/'],
    ['http://user:secret@localhost:4873/npm/', 'http://localhost:4873/npm/'],
  ])('removes the username and password from %s', (url, expected) => {
    expect(redactRegistryCredentials(url)).toBe(expected);
  });

  test.each([
    'https://registry.npmjs.org/',
    'http://localhost:4873/',
    'https://npm.pkg.github.com/@scope/',
    'not a url',
    'localhost:4873',
    'app@1.0.0',
    '@scope/app@1.0.0',
  ])('returns %s unchanged', (url) => {
    expect(redactRegistryCredentials(url)).toBe(url);
  });

  test.each([
    [
      'https://user:secret@registry.example.test:port/',
      'https://registry.example.test:port/',
    ],
    ['//user:secret@registry.example.test/', '//registry.example.test/'],
    ['user:secret@registry.example.test', 'registry.example.test'],
    ['user:se@cret@localhost:4873', 'localhost:4873'],
  ])(
    'removes the credentials from %s, which is not a URL',
    (value, expected) => {
      expect(redactRegistryCredentials(value)).toBe(expected);
    },
  );
});
