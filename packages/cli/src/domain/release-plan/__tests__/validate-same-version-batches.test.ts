import { describe, expect, test } from 'vitest';

import type { VersionflowConfig } from '@versionflow/config';
import { stripAnsi } from '../../../test-support/strip-ansi.js';
import { validateSameVersionBatches } from '../validate-same-version-batches.js';
import { packageDetails } from '../../../test-support/package-details.js';

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    stable: {
      type: 'stable',
      releaseBranch: 'main',
      include: ['pkg-a', 'pkg-b'],
      sameVersionPackages: [['pkg-a', 'pkg-b']],
    },
    other: {
      type: 'stable',
      releaseBranch: 'release',
      include: ['pkg-c', 'pkg-d'],
      sameVersionPackages: [['pkg-c', 'pkg-d']],
    },
  },
};

describe('validateSameVersionBatches', () => {
  test('accepts a batch whose members share a version', () => {
    const group = validateSameVersionBatches(
      ['stable'],
      CONFIG,
      {
        'pkg-a': packageDetails('pkg-a', '1.2.3'),
        'pkg-b': packageDetails('pkg-b', '1.2.3'),
      },
      '/ws',
    );

    expect(group).toBeUndefined();
  });

  test('reports a drifted batch, naming every member and its version', () => {
    const group = validateSameVersionBatches(
      ['stable'],
      CONFIG,
      {
        'pkg-a': packageDetails('pkg-a', '1.2.3'),
        'pkg-b': packageDetails('pkg-b', '1.1.0'),
      },
      '/ws',
    );

    expect(group?.fileAbsolutePath).toBe('/ws/.versionflow/config.json');
    expect(group?.activity).toBe('checking linked package versions');
    expect(
      group?.problems.map((problem) => stripAnsi(problem.message)),
    ).toEqual([
      'Packages linked by "sameVersionPackages" must be on the same version before a release:\n' +
        '    releaseFlows.stable.sameVersionPackages.0\n' +
        '      pkg-a  1.2.3\n' +
        '      pkg-b  1.1.0',
    ]);
  });

  test('does not check batches of flows outside the run', () => {
    const group = validateSameVersionBatches(
      ['stable'],
      CONFIG,
      {
        'pkg-a': packageDetails('pkg-a', '1.2.3'),
        'pkg-b': packageDetails('pkg-b', '1.2.3'),
        'pkg-c': packageDetails('pkg-c', '1.0.0'),
        'pkg-d': packageDetails('pkg-d', '2.0.0'),
      },
      '/ws',
    );

    expect(group).toBeUndefined();
  });

  test('reports every drifted batch in the run', () => {
    const group = validateSameVersionBatches(
      ['stable', 'other'],
      CONFIG,
      {
        'pkg-a': packageDetails('pkg-a', '1.2.3'),
        'pkg-b': packageDetails('pkg-b', '1.1.0'),
        'pkg-c': packageDetails('pkg-c', '1.0.0'),
        'pkg-d': packageDetails('pkg-d', '2.0.0'),
      },
      '/ws',
    );

    expect(
      group?.problems.map((problem) => stripAnsi(problem.message)),
    ).toEqual([
      expect.stringContaining('releaseFlows.stable.sameVersionPackages.0'),
      expect.stringContaining('releaseFlows.other.sameVersionPackages.0'),
    ]);
  });
});
