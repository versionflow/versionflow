import { readFileSync } from 'node:fs';

import { describe, expect, test } from 'vitest';

import { readPackageIdentity } from '../read-package-identity.js';

describe('readPackageIdentity', () => {
  test("returns the CLI package's own name and version", () => {
    const { version } = JSON.parse(
      readFileSync(
        new URL('../../../../package.json', import.meta.url),
        'utf8',
      ),
    ) as { version: string };

    expect(readPackageIdentity()).toEqual({
      name: '@versionflow/cli',
      version,
    });
  });
});
