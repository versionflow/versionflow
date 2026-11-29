import { describe, expect, test } from 'vitest';

import type { PackagesState } from '../../../shared/types/packages-state.js';
import { mapChangedFilesToPackages } from '../map-changed-files-to-packages.js';
import { packageDetails } from '../../../test-support/package-details.js';

const REPO_ROOT = '/repo';

const STATE: PackagesState = {
  'pkg-a': packageDetails('pkg-a', '1.0.0', {
    absoluteDirPath: '/repo/packages/a',
  }),
  'pkg-b': packageDetails('pkg-b', '1.0.0', {
    absoluteDirPath: '/repo/packages/b',
  }),
  'pkg-ab': packageDetails('pkg-ab', '1.0.0', {
    absoluteDirPath: '/repo/packages/ab',
  }),
  'pkg-nested': packageDetails('pkg-nested', '1.0.0', {
    absoluteDirPath: '/repo/packages/a/nested',
  }),
};

const ALL_IN_FLOWS = new Set(['pkg-a', 'pkg-b', 'pkg-ab', 'pkg-nested']);

describe('mapChangedFilesToPackages', () => {
  test('maps a file to the package that contains it', () => {
    expect(
      mapChangedFilesToPackages({
        changedFiles: ['packages/a/src/index.ts'],
        repoRoot: REPO_ROOT,
        packagesState: STATE,
        packagesInFlows: ALL_IN_FLOWS,
      }),
    ).toEqual(new Set(['pkg-a']));
  });

  test('gives a nested package precedence over its parent', () => {
    expect(
      mapChangedFilesToPackages({
        changedFiles: ['packages/a/nested/src/index.ts'],
        repoRoot: REPO_ROOT,
        packagesState: STATE,
        packagesInFlows: ALL_IN_FLOWS,
      }),
    ).toEqual(new Set(['pkg-nested']));
  });

  test('does not claim a file whose path merely shares a prefix with a package dir', () => {
    // `startsWith` would map this to pkg-a; path.relative gives '../ab/src/index.ts'.
    expect(
      mapChangedFilesToPackages({
        changedFiles: ['packages/ab/src/index.ts'],
        repoRoot: REPO_ROOT,
        packagesState: {
          'pkg-a': packageDetails('pkg-a', '1.0.0', {
            absoluteDirPath: '/repo/packages/a',
          }),
        },
        packagesInFlows: new Set(['pkg-a']),
      }),
    ).toEqual(new Set());
  });

  test('ignores files that belong to no package', () => {
    expect(
      mapChangedFilesToPackages({
        changedFiles: [
          'README.md',
          'docs/guide.md',
          '.versionflow/stable/abc.md',
        ],
        repoRoot: REPO_ROOT,
        packagesState: STATE,
        packagesInFlows: ALL_IN_FLOWS,
      }),
    ).toEqual(new Set());
  });

  test('maps an untracked directory entry to its package', () => {
    expect(
      mapChangedFilesToPackages({
        changedFiles: ['packages/b/'],
        repoRoot: REPO_ROOT,
        packagesState: STATE,
        packagesInFlows: ALL_IN_FLOWS,
      }),
    ).toEqual(new Set(['pkg-b']));
  });

  test('drops packages that are in no release flow', () => {
    expect(
      mapChangedFilesToPackages({
        changedFiles: ['packages/a/index.ts', 'packages/b/index.ts'],
        repoRoot: REPO_ROOT,
        packagesState: STATE,
        packagesInFlows: new Set(['pkg-a']),
      }),
    ).toEqual(new Set(['pkg-a']));
  });

  test('collects every package touched across many files', () => {
    expect(
      mapChangedFilesToPackages({
        changedFiles: [
          'packages/a/index.ts',
          'packages/a/other.ts',
          'packages/b/index.ts',
        ],
        repoRoot: REPO_ROOT,
        packagesState: STATE,
        packagesInFlows: ALL_IN_FLOWS,
      }),
    ).toEqual(new Set(['pkg-a', 'pkg-b']));
  });
});
