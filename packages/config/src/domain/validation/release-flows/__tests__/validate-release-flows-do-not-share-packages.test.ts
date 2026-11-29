import { describe, expect, test } from 'vitest';

import { validateReleaseFlowsDoNotSharePackages } from '../validate-release-flows-do-not-share-packages.js';

describe('validateReleaseFlowsDoNotSharePackages', () => {
  test('accepts packages named like Object properties, each in one flow', () => {
    expect(
      validateReleaseFlowsDoNotSharePackages({
        stable: {
          type: 'stable',
          releaseBranch: 'main',
          include: ['constructor', 'toString', '__proto__'],
        },
      }),
    ).toEqual([]);
  });

  test('reports a package named like an Object property that two flows include', () => {
    expect(
      validateReleaseFlowsDoNotSharePackages({
        stable: {
          type: 'stable',
          releaseBranch: 'main',
          include: ['constructor', 'toString', '__proto__'],
        },
        docs: {
          type: 'stable',
          releaseBranch: 'main',
          include: ['__proto__', 'toString', 'constructor'],
        },
      }),
    ).toEqual([
      {
        location: { kind: 'json', value: 'releaseFlows' },
        message:
          'Package "constructor" must not be included in multiple release flows: "stable", "docs"',
      },
      {
        location: { kind: 'json', value: 'releaseFlows' },
        message:
          'Package "toString" must not be included in multiple release flows: "stable", "docs"',
      },
      {
        location: { kind: 'json', value: 'releaseFlows' },
        message:
          'Package "__proto__" must not be included in multiple release flows: "stable", "docs"',
      },
    ]);
  });
});
