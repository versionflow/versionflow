import { describe, expect, test } from 'vitest';

import type { PackagesState } from '../../../shared/types/packages-state.js';
import { buildPackageReleases } from '../build-package-releases.js';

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

describe('buildPackageReleases', () => {
  test('builds a release record with paths and changeset messages', () => {
    const releases = buildPackageReleases(
      {
        'pkg-a': {
          bumpType: 'minor',
          messagesPerCategory: { Features: ['Add a thing'] },
        },
      },
      { 'pkg-a': '1.3.0' },
      PACKAGES_STATE,
      {},
    );

    expect(releases['pkg-a']).toEqual({
      oldVersion: '1.2.3',
      newVersion: '1.3.0',
      pkgJsonAbsolutePath: '/repo/packages/pkg-a/package.json',
      changelogAbsolutePath: '/repo/packages/pkg-a/CHANGELOG.md',
      releaseMessagesPerCategory: { Features: ['Add a thing'] },
    });
  });

  test('adds dependency update lines under their own category', () => {
    const releases = buildPackageReleases(
      {
        'pkg-a': {
          bumpType: 'patch',
          messagesPerCategory: { Fixes: ['Fix a thing'] },
        },
      },
      { 'pkg-a': '1.2.4' },
      PACKAGES_STATE,
      { 'pkg-a': ['pkg-b@2.0.0'] },
    );

    expect(releases['pkg-a']?.releaseMessagesPerCategory).toEqual({
      Fixes: ['Fix a thing'],
      'Dependency updates': ['pkg-b@2.0.0'],
    });
  });

  test('a package bumped only to stay in sync carries no messages at all', () => {
    const releases = buildPackageReleases(
      {
        'pkg-b': {
          bumpType: 'minor',
          messagesPerCategory: {},
        },
      },
      { 'pkg-b': '1.3.0' },
      PACKAGES_STATE,
      {},
    );

    expect(releases['pkg-b']?.releaseMessagesPerCategory).toEqual({});
    expect(releases['pkg-b']?.newVersion).toBe('1.3.0');
  });

  test('has no release for a name that is only an Object property', () => {
    const releases = buildPackageReleases(
      {
        'pkg-a': {
          bumpType: 'minor',
          messagesPerCategory: { Features: ['Add a thing'] },
        },
      },
      { 'pkg-a': '1.3.0' },
      PACKAGES_STATE,
      {},
    );

    expect(releases['constructor']).toBeUndefined();
    expect(releases['toString']).toBeUndefined();
  });
});
