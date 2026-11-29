import { describe, expect, test } from 'vitest';

import type { VersionflowConfig } from '@versionflow/config';
import { buildPackageGroups } from '../build-package-groups.js';
import { stripAnsi } from '../../test-support/strip-ansi.js';

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    'api-flow': {
      type: 'stable',
      releaseBranch: 'main',
      include: ['pkg-parser', 'pkg-formatter', 'pkg-cli'],
    },
    'docs-flow': {
      type: 'stable',
      releaseBranch: 'main',
      include: ['pkg-docs'],
    },
  },
};

describe('buildPackageGroups', () => {
  test('returns only the flow groups when nothing changed', () => {
    const groups = buildPackageGroups({
      config: CONFIG,
      changedPackages: new Set(),
      baseRef: 'main',
    });

    expect(groups.map((group) => group.key)).toEqual(['api-flow', 'docs-flow']);
    expect(groups[0]?.packages.map((choice) => choice.value)).toEqual([
      'pkg-parser',
      'pkg-formatter',
      'pkg-cli',
    ]);
  });

  test('returns only the flow groups when every package changed', () => {
    const groups = buildPackageGroups({
      config: CONFIG,
      changedPackages: new Set([
        'pkg-parser',
        'pkg-formatter',
        'pkg-cli',
        'pkg-docs',
      ]),
      baseRef: 'main',
    });

    expect(groups.map((group) => group.key)).toEqual(['api-flow', 'docs-flow']);
  });

  test('puts a changed group first and removes those packages from their flows', () => {
    const groups = buildPackageGroups({
      config: CONFIG,
      changedPackages: new Set(['pkg-parser', 'pkg-formatter']),
      baseRef: 'main',
    });

    expect(groups).toHaveLength(3);
    expect(stripAnsi(groups[0]?.label ?? '')).toBe('Changed since main');
    expect(groups[0]?.packages.map((choice) => choice.value)).toEqual([
      'pkg-formatter',
      'pkg-parser',
    ]);
    expect(groups[1]?.key).toBe('api-flow');
    expect(groups[1]?.packages.map((choice) => choice.value)).toEqual([
      'pkg-cli',
    ]);
    expect(groups[2]?.key).toBe('docs-flow');
  });

  test('omits a flow group left with no packages', () => {
    const groups = buildPackageGroups({
      config: CONFIG,
      changedPackages: new Set(['pkg-docs']),
      baseRef: 'main',
    });

    expect(groups.map((group) => group.key)).toEqual(['changed', 'api-flow']);
  });

  test('annotates each changed row with its flow', () => {
    const groups = buildPackageGroups({
      config: CONFIG,
      changedPackages: new Set(['pkg-parser']),
      baseRef: 'main',
    });

    const rowName = groups[0]?.packages[0]?.name ?? '';

    expect(stripAnsi(rowName)).toBe('pkg-parser  api-flow');
  });

  test('labels the group for the ref that actually won', () => {
    const groups = buildPackageGroups({
      config: CONFIG,
      changedPackages: new Set(['pkg-parser']),
      baseRef: 'origin/main',
    });

    expect(stripAnsi(groups[0]?.label ?? '')).toBe('Changed since origin/main');
  });

  test('labels the group as uncommitted when no base was derived', () => {
    const groups = buildPackageGroups({
      config: CONFIG,
      changedPackages: new Set(['pkg-parser']),
      baseRef: undefined,
    });

    expect(groups[0]?.label).toBe('Changed (uncommitted)');
  });

  test('ignores a changed package that is in no flow', () => {
    const groups = buildPackageGroups({
      config: CONFIG,
      changedPackages: new Set(['pkg-parser', 'pkg-not-in-any-flow']),
      baseRef: 'main',
    });

    expect(groups[0]?.packages.map((choice) => choice.value)).toEqual([
      'pkg-parser',
    ]);
  });

  test('avoids colliding with a flow that is itself named "changed"', () => {
    const config: VersionflowConfig = {
      releaseFlows: {
        changed: {
          type: 'stable',
          releaseBranch: 'main',
          include: ['pkg-a', 'pkg-b'],
        },
      },
    };

    const groups = buildPackageGroups({
      config,
      changedPackages: new Set(['pkg-a']),
      baseRef: 'main',
    });

    expect(groups[0]?.key).not.toBe('changed');
    expect(new Set(groups.map((group) => group.key)).size).toBe(groups.length);
  });

  describe('isSelectable', () => {
    const config: VersionflowConfig = {
      releaseFlows: {
        flow: {
          type: 'stable',
          releaseBranch: 'main',
          include: ['a', 'b', 'c'],
        },
      },
    };
    const isSelectable = (name: string) => name !== 'b';

    test('leaves non-selectable packages out of every group, changed included', () => {
      const groups = buildPackageGroups({
        config,
        changedPackages: new Set(['a', 'b']),
        baseRef: 'main',
        isSelectable,
      });

      expect(groups.map((group) => stripAnsi(group.label))).toEqual([
        'Changed since main',
        'flow',
      ]);
      expect(
        groups.flatMap((group) => group.packages.map((p) => p.value)),
      ).toEqual(['a', 'c']);
    });

    test('adds no changed group when every selectable package changed', () => {
      const groups = buildPackageGroups({
        config,
        changedPackages: new Set(['a', 'c']),
        baseRef: 'main',
        isSelectable,
      });

      expect(groups.map((group) => group.key)).toEqual(['flow']);
      expect(groups[0]?.packages.map((choice) => choice.value)).toEqual([
        'a',
        'c',
      ]);
    });

    test('produces no group for a flow whose only package is not selectable', () => {
      const groups = buildPackageGroups({
        config: {
          releaseFlows: {
            ...config.releaseFlows,
            internal: {
              type: 'stable',
              releaseBranch: 'main',
              include: ['private-pkg'],
            },
          },
        },
        changedPackages: new Set(),
        baseRef: 'main',
        isSelectable: (name) => name !== 'private-pkg',
      });

      expect(groups.map((group) => group.key)).toEqual(['flow']);
    });
  });
});
