import { describe, expect, test } from 'vitest';

import type { PackagesState } from '../../../shared/types/packages-state.js';
import type { VersionflowConfig } from '@versionflow/config';
import { stripAnsi } from '../../../test-support/strip-ansi.js';
import { validateFlowPackagesExist } from '../validate-flow-packages-exist.js';
import { packageDetails } from '../../../test-support/package-details.js';

// `include` holds exact package names; the config has no glob or exclude
// field, so nothing else decides which packages a flow names.
const CONFIG: VersionflowConfig = {
  releaseFlows: {
    web: {
      type: 'stable',
      releaseBranch: 'main',
      include: ['app', 'ghost', 'ui', 'phantom'],
    },
    core: {
      type: 'stable',
      releaseBranch: 'main',
      include: ['spectre', 'lib'],
      sameVersionPackages: [['lib', 'spectre']],
    },
  },
};

const ALL_PRESENT: PackagesState = {
  app: packageDetails('app', '1.0.0'),
  ghost: packageDetails('ghost', '1.0.0'),
  ui: packageDetails('ui', '1.0.0'),
  phantom: packageDetails('phantom', '1.0.0'),
  spectre: packageDetails('spectre', '1.0.0'),
  lib: packageDetails('lib', '1.0.0'),
};

function plain(group: ReturnType<typeof validateFlowPackagesExist>) {
  return group?.problems.map((problem) => ({
    message: stripAnsi(problem.message),
    location: problem.location,
  }));
}

describe('validateFlowPackagesExist', () => {
  test('returns undefined when every included package is in the workspace', () => {
    expect(
      validateFlowPackagesExist(['web', 'core'], CONFIG, ALL_PRESENT, '/ws'),
    ).toBeUndefined();
  });

  test('reports one missing package at its include index, in a config-file group', () => {
    const group = validateFlowPackagesExist(
      ['web'],
      CONFIG,
      {
        app: packageDetails('app', '1.0.0'),
        ui: packageDetails('ui', '1.0.0'),
        phantom: packageDetails('phantom', '1.0.0'),
      },
      '/ws',
    );

    expect(group?.fileAbsolutePath).toBe('/ws/.versionflow/config.json');
    expect(group?.activity).toBe('checking release flow packages');
    expect(plain(group)).toEqual([
      {
        message: 'Package "ghost" does not exist in the workspace.',
        location: { kind: 'json', value: 'releaseFlows.web.include.1' },
      },
    ]);
  });

  test('reports several missing packages in flow order, then index order', () => {
    const group = validateFlowPackagesExist(
      ['web', 'core'],
      CONFIG,
      {
        app: packageDetails('app', '1.0.0'),
        ui: packageDetails('ui', '1.0.0'),
        lib: packageDetails('lib', '1.0.0'),
      },
      '/ws',
    );

    expect(plain(group)).toEqual([
      {
        message: 'Package "ghost" does not exist in the workspace.',
        location: { kind: 'json', value: 'releaseFlows.web.include.1' },
      },
      {
        message: 'Package "phantom" does not exist in the workspace.',
        location: { kind: 'json', value: 'releaseFlows.web.include.3' },
      },
      {
        message: 'Package "spectre" does not exist in the workspace.',
        location: { kind: 'json', value: 'releaseFlows.core.include.0' },
      },
    ]);
  });

  test('follows the order of the flows it is given', () => {
    const group = validateFlowPackagesExist(
      ['core', 'web'],
      CONFIG,
      {
        app: packageDetails('app', '1.0.0'),
        ui: packageDetails('ui', '1.0.0'),
        phantom: packageDetails('phantom', '1.0.0'),
        lib: packageDetails('lib', '1.0.0'),
      },
      '/ws',
    );

    expect(plain(group)?.map((problem) => problem.location?.value)).toEqual([
      'releaseFlows.core.include.0',
      'releaseFlows.web.include.1',
    ]);
  });

  test('checks only the flows it is given', () => {
    expect(
      validateFlowPackagesExist(
        ['web'],
        CONFIG,
        {
          app: packageDetails('app', '1.0.0'),
          ghost: packageDetails('ghost', '1.0.0'),
          ui: packageDetails('ui', '1.0.0'),
          phantom: packageDetails('phantom', '1.0.0'),
        },
        '/ws',
      ),
    ).toBeUndefined();
  });

  test('reports a missing sameVersionPackages member once, at its include index', () => {
    const group = validateFlowPackagesExist(
      ['core'],
      CONFIG,
      { lib: packageDetails('lib', '1.0.0') },
      '/ws',
    );

    expect(plain(group)).toEqual([
      {
        message: 'Package "spectre" does not exist in the workspace.',
        location: { kind: 'json', value: 'releaseFlows.core.include.0' },
      },
    ]);
  });
});
