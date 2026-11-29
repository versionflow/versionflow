import { describe, expect, test } from 'vitest';

import { redactRegistryCredentialsInMessage } from '../redact-registry-credentials-in-message.js';

describe('redactRegistryCredentialsInMessage', () => {
  test('removes the credentials from every URL in a message', () => {
    expect(
      redactRegistryCredentialsInMessage(
        'Cannot publish /repo/app to https://user:secret@a.example.test/ with Yarn: its package.json sets publishConfig.registry to https://user:se@cret@b.example.test:port/, which Yarn always prefers.',
      ),
    ).toBe(
      'Cannot publish /repo/app to https://a.example.test/ with Yarn: its package.json sets publishConfig.registry to https://b.example.test:port/, which Yarn always prefers.',
    );
  });

  test('removes the credentials from a URL without a scheme', () => {
    expect(
      redactRegistryCredentialsInMessage(
        'registry //user:secret@registry.example.test/ refused the upload',
      ),
    ).toBe('registry //registry.example.test/ refused the upload');
  });

  test.each([
    'Failed to publish npm:pkg@1.0.0 and @scope/name@1.2.3',
    'yarn npm publish failed with exit code 1 in /repo/packages/app',
    'https://npm.pkg.github.com/@scope/ answered 403',
    'alias "lib": "npm:other@^2.0.0", from file:../lib@local',
  ])('returns %s unchanged', (message) => {
    expect(redactRegistryCredentialsInMessage(message)).toBe(message);
  });
});
