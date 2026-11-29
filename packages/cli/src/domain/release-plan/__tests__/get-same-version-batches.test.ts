import { describe, expect, test } from 'vitest';

import type { VersionflowConfig } from '@versionflow/config';
import { getSameVersionBatches } from '../get-same-version-batches.js';

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    stable: {
      type: 'stable',
      releaseBranch: 'main',
      include: ['pkg-a', 'pkg-b', 'pkg-c', 'pkg-d'],
      sameVersionPackages: [
        ['pkg-a', 'pkg-b'],
        ['pkg-c', 'pkg-d'],
      ],
    },
    other: {
      type: 'stable',
      releaseBranch: 'release',
      include: ['pkg-e', 'pkg-f'],
      sameVersionPackages: [['pkg-e', 'pkg-f']],
    },
    plain: {
      type: 'stable',
      releaseBranch: 'plain',
      include: ['pkg-g'],
    },
  },
};

describe('getSameVersionBatches', () => {
  test('flattens the batches of the selected flows, keeping their index', () => {
    expect(getSameVersionBatches(['stable'], CONFIG)).toEqual([
      { flowName: 'stable', batchIndex: 0, packages: ['pkg-a', 'pkg-b'] },
      { flowName: 'stable', batchIndex: 1, packages: ['pkg-c', 'pkg-d'] },
    ]);
  });

  test('ignores flows that are not selected', () => {
    const batches = getSameVersionBatches(['other'], CONFIG);

    expect(batches).toHaveLength(1);
    expect(batches[0]?.flowName).toBe('other');
  });

  test('returns nothing for a flow with no linked packages', () => {
    expect(getSameVersionBatches(['plain'], CONFIG)).toEqual([]);
  });

  test('ignores a flow name that is not in the config', () => {
    expect(getSameVersionBatches(['nope'], CONFIG)).toEqual([]);
  });
});
