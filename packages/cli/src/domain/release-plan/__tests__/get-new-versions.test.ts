import type { VersionBumpType } from '@versionflow/config';
import { describe, expect, test } from 'vitest';

import type {
  BumpIntents,
  PackageFlowMap,
} from '../../../shared/types/release.js';
import type { PackagesState } from '../../../shared/types/packages-state.js';
import { getNewVersions } from '../get-new-versions.js';

const PACKAGES_STATE: PackagesState = {
  'pkg-a': {
    packageJson: { name: 'pkg-a', version: '1.2.3' },
    dependencies: {},
    absoluteDirPath: '/repo/packages/pkg-a',
  },
  'pkg-b': {
    packageJson: { name: 'pkg-b', version: '1.2.3' },
    dependencies: {},
    absoluteDirPath: '/repo/packages/pkg-b',
  },
};

function intents(bumpType: VersionBumpType): BumpIntents {
  return {
    'pkg-a': { bumpType, messagesPerCategory: {} },
    'pkg-b': { bumpType, messagesPerCategory: {} },
  };
}

const STABLE_FLOWS: PackageFlowMap = {
  'pkg-a': {},
  'pkg-b': {},
};

const PRERELEASE_FLOWS: PackageFlowMap = {
  'pkg-a': { prereleaseTag: 'next' },
  'pkg-b': { prereleaseTag: 'next' },
};

describe('getNewVersions', () => {
  test('applies the bump type to each package current version', () => {
    expect(
      getNewVersions(intents('minor'), PACKAGES_STATE, STABLE_FLOWS),
    ).toEqual({ 'pkg-a': '1.3.0', 'pkg-b': '1.3.0' });
  });

  test('applies the prerelease tag of each package flow', () => {
    expect(
      getNewVersions(intents('patch'), PACKAGES_STATE, PRERELEASE_FLOWS),
    ).toEqual({ 'pkg-a': '1.3.0-next.0', 'pkg-b': '1.3.0-next.0' });
  });

  test('throws when an intent names a package that is not in the workspace', () => {
    expect(() =>
      getNewVersions(
        {
          'pkg-missing': {
            bumpType: 'patch',
            messagesPerCategory: {},
          },
        },
        PACKAGES_STATE,
        STABLE_FLOWS,
      ),
    ).toThrow(/pkg-missing/);
  });

  test('has no version for a name that is only an Object property', () => {
    const newVersions = getNewVersions(
      intents('patch'),
      PACKAGES_STATE,
      STABLE_FLOWS,
    );

    expect(newVersions['constructor']).toBeUndefined();
    expect(newVersions['toString']).toBeUndefined();
  });
});
