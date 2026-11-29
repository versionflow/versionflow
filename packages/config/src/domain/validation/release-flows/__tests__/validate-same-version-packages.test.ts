import { describe, expect, test } from 'vitest';

import { validateSameVersionPackages } from '../validate-same-version-packages.js';

describe('validateSameVersionPackages', () => {
  test('accepts packages named like Object properties, each in one batch', () => {
    expect(
      validateSameVersionPackages({
        stable: {
          type: 'stable',
          releaseBranch: 'main',
          include: ['constructor', 'toString', '__proto__', 'pkg-a'],
          sameVersionPackages: [
            ['constructor', 'toString'],
            ['__proto__', 'pkg-a'],
          ],
        },
      }),
    ).toEqual([]);
  });

  test('reports a package named like an Object property that two batches list', () => {
    expect(
      validateSameVersionPackages({
        stable: {
          type: 'stable',
          releaseBranch: 'main',
          include: ['constructor', 'toString', '__proto__'],
          sameVersionPackages: [
            ['constructor', 'toString', '__proto__'],
            ['__proto__', 'toString', 'constructor'],
          ],
        },
      }),
    ).toEqual([
      {
        location: {
          kind: 'json',
          value: 'releaseFlows.stable.sameVersionPackages',
        },
        message: 'Package "constructor" must not occur in multiple batches',
      },
      {
        location: {
          kind: 'json',
          value: 'releaseFlows.stable.sameVersionPackages',
        },
        message: 'Package "toString" must not occur in multiple batches',
      },
      {
        location: {
          kind: 'json',
          value: 'releaseFlows.stable.sameVersionPackages',
        },
        message: 'Package "__proto__" must not occur in multiple batches',
      },
    ]);
  });
});
