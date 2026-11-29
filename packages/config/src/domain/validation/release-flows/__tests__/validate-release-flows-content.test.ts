import { describe, expect, test } from 'vitest';

import { validateReleaseFlowsContent } from '../validate-release-flows-content.js';

describe('validateReleaseFlowsContent', () => {
  test('should return an error if multiple flows include the same package', () => {
    expect(
      validateReleaseFlowsContent({
        next: {
          type: 'prerelease',
          include: ['pkg-a', 'pkg-b'],
          stableReleaseBranch: 'main',
          prereleaseStages: {
            next: { tag: 'next', releaseBranch: 'next' },
          },
        },
        stable: {
          type: 'stable',
          releaseBranch: 'main',
          include: ['pkg-a', 'pkg-c'],
        },
        docs: {
          type: 'stable',
          releaseBranch: 'main',
          include: ['pkg-c', 'pkg-a'],
        },
      }),
    ).toEqual([
      {
        location: { kind: 'json', value: 'releaseFlows' },
        message:
          'Package "pkg-a" must not be included in multiple release flows: "next", "stable", "docs"',
      },
      {
        location: { kind: 'json', value: 'releaseFlows' },
        message:
          'Package "pkg-c" must not be included in multiple release flows: "stable", "docs"',
      },
    ]);
  });
  test('should return an error if multiple shared version batches have the same package', () => {
    expect(
      validateReleaseFlowsContent({
        stable: {
          type: 'stable',
          releaseBranch: 'main',
          include: ['pkg-a', 'pkg-b', 'pkg-c', 'pkg-d'],
          sameVersionPackages: [
            ['pkg-a', 'pkg-b', 'pkg-c'],
            ['pkg-a', 'pkg-b', 'pkg-d'],
          ],
        },
      }),
    ).toEqual([
      {
        location: {
          kind: 'json',
          value: 'releaseFlows.stable.sameVersionPackages',
        },
        message: 'Package "pkg-a" must not occur in multiple batches',
      },
      {
        location: {
          kind: 'json',
          value: 'releaseFlows.stable.sameVersionPackages',
        },
        message: 'Package "pkg-b" must not occur in multiple batches',
      },
    ]);
  });
  test('should return an error if the shared version batch has packages that are not in included in the release flow', () => {
    expect(
      validateReleaseFlowsContent({
        stable: {
          type: 'stable',
          releaseBranch: 'main',
          include: ['pkg-a', 'pkg-d'],
          sameVersionPackages: [
            ['pkg-a', 'pkg-b'],
            ['pkg-c', 'pkg-d'],
          ],
        },
      }),
    ).toEqual([
      {
        location: {
          kind: 'json',
          value: 'releaseFlows.stable.sameVersionPackages.0.1',
        },
        message: 'Package "pkg-b" must be included in the release flow',
      },
      {
        location: {
          kind: 'json',
          value: 'releaseFlows.stable.sameVersionPackages.1.0',
        },
        message: 'Package "pkg-c" must be included in the release flow',
      },
    ]);
  });
});
