import { describe, expect, test } from 'vitest';

import type { PackageFlowMap } from '../../../shared/types/release.js';
import type { PackagesState } from '../../../shared/types/packages-state.js';
import { getDependencyUpdates } from '../get-dependency-updates.js';
import { packageDetails } from '../../../test-support/package-details.js';

const FLOWS: PackageFlowMap = {
  'pkg-a': {},
  'pkg-b': {},
};

describe('getDependencyUpdates', () => {
  test('rewrites a broken specifier and records a changelog line', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };

    const { versionSpecifiersToUpdate, dependencyUpdateMessages } =
      getDependencyUpdates(
        { 'pkg-a': '2.0.0', 'pkg-b': '1.0.1' },
        packagesState,
        FLOWS,
      );

    expect(versionSpecifiersToUpdate['pkg-b']).toEqual([
      {
        oldVersionSpecifier: '^1.0.0',
        newVersionSpecifier: '^2.0.0',
        dependencyType: 'prod',
        dependencyName: 'pkg-a',
      },
    ]);
    expect(dependencyUpdateMessages['pkg-b']).toEqual(['pkg-a@2.0.0']);
  });

  test('rewrites a dev dependency specifier without a changelog line', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'dev', versionSpecifier: '^1.0.0' }],
        },
      }),
    };

    const { versionSpecifiersToUpdate, dependencyUpdateMessages } =
      getDependencyUpdates({ 'pkg-a': '2.0.0' }, packagesState, FLOWS);

    expect(versionSpecifiersToUpdate['pkg-b']).toHaveLength(1);
    expect(dependencyUpdateMessages).toEqual({});
  });

  test('records no specifier update for a wildcard workspace specifier', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: 'workspace:*' }],
        },
      }),
    };

    const { versionSpecifiersToUpdate, dependencyUpdateMessages } =
      getDependencyUpdates(
        { 'pkg-a': '1.1.0', 'pkg-b': '1.0.1' },
        packagesState,
        FLOWS,
      );

    expect(versionSpecifiersToUpdate).toEqual({});
    expect(dependencyUpdateMessages['pkg-b']).toEqual(['pkg-a@1.1.0']);
  });

  test('leaves a dependent outside the released flows entirely alone', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-z'] }),
      'pkg-z': packageDetails('pkg-z', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };

    const { versionSpecifiersToUpdate, dependencyUpdateMessages } =
      getDependencyUpdates({ 'pkg-a': '2.0.0' }, packagesState, FLOWS);

    expect(versionSpecifiersToUpdate).toEqual({});
    expect(dependencyUpdateMessages).toEqual({});
  });

  test('collects one line per released dependency', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-c': packageDetails('pkg-c', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
          'pkg-c': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };

    const { dependencyUpdateMessages } = getDependencyUpdates(
      { 'pkg-a': '2.0.0', 'pkg-c': '2.0.0', 'pkg-b': '1.0.1' },
      packagesState,
      { ...FLOWS, 'pkg-c': {} },
    );

    expect(dependencyUpdateMessages['pkg-b']?.sort()).toEqual([
      'pkg-a@2.0.0',
      'pkg-c@2.0.0',
    ]);
  });

  test.each([
    'file:../pkg-a',
    'link:../pkg-a',
    'npm:@x/pkg-a@^1.0.0',
    'github:x/pkg-a',
    'git+https://github.com/x/pkg-a.git',
    'https://example.com/pkg-a.tgz',
    'next',
    'latest',
    'workspace:../pkg-a',
  ])(
    'records no update and no changelog line for a %s specifier',
    (specifier) => {
      const packagesState: PackagesState = {
        'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
        'pkg-b': packageDetails('pkg-b', '1.0.0', {
          dependencies: {
            'pkg-a': [{ type: 'prod', versionSpecifier: specifier }],
          },
        }),
      };

      const { versionSpecifiersToUpdate, dependencyUpdateMessages } =
        getDependencyUpdates(
          { 'pkg-a': '2.0.0', 'pkg-b': '1.0.1' },
          packagesState,
          FLOWS,
        );

      expect(versionSpecifiersToUpdate).toEqual({});
      expect(dependencyUpdateMessages).toEqual({});
    },
  );

  test('rewrites the dev range of a peer + dev dependency even when the peer range still holds', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [
            { type: 'dev', versionSpecifier: '^1.2.0' },
            { type: 'peer', versionSpecifier: '>=1.0.0' },
          ],
        },
      }),
    };

    const { versionSpecifiersToUpdate, dependencyUpdateMessages } =
      getDependencyUpdates({ 'pkg-a': '2.0.0' }, packagesState, FLOWS);

    expect(versionSpecifiersToUpdate['pkg-b']).toEqual([
      {
        oldVersionSpecifier: '^1.2.0',
        newVersionSpecifier: '^2.0.0',
        dependencyType: 'dev',
        dependencyName: 'pkg-a',
      },
    ]);
    expect(dependencyUpdateMessages).toEqual({});
  });

  test('rewrites every broken edge of a prod + dev dependency, with one changelog line', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [
            { type: 'prod', versionSpecifier: '^1.0.0' },
            { type: 'dev', versionSpecifier: 'workspace:~1.0.0' },
          ],
        },
      }),
    };

    const { versionSpecifiersToUpdate, dependencyUpdateMessages } =
      getDependencyUpdates(
        { 'pkg-a': '2.0.0', 'pkg-b': '1.0.1' },
        packagesState,
        FLOWS,
      );

    expect(versionSpecifiersToUpdate['pkg-b']).toEqual([
      {
        oldVersionSpecifier: '^1.0.0',
        newVersionSpecifier: '^2.0.0',
        dependencyType: 'prod',
        dependencyName: 'pkg-a',
      },
      {
        oldVersionSpecifier: 'workspace:~1.0.0',
        newVersionSpecifier: 'workspace:~2.0.0',
        dependencyType: 'dev',
        dependencyName: 'pkg-a',
      },
    ]);
    expect(dependencyUpdateMessages['pkg-b']).toEqual(['pkg-a@2.0.0']);
  });

  test('writes one changelog line when two non-dev edges both force the release', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [
            { type: 'prod', versionSpecifier: 'workspace:*' },
            { type: 'peer', versionSpecifier: '^1.0.0' },
          ],
        },
      }),
    };

    const { versionSpecifiersToUpdate, dependencyUpdateMessages } =
      getDependencyUpdates(
        { 'pkg-a': '2.0.0', 'pkg-b': '1.0.1' },
        packagesState,
        FLOWS,
      );

    expect(versionSpecifiersToUpdate['pkg-b']).toEqual([
      {
        oldVersionSpecifier: '^1.0.0',
        newVersionSpecifier: '^2.0.0',
        dependencyType: 'peer',
        dependencyName: 'pkg-a',
      },
    ]);
    expect(dependencyUpdateMessages['pkg-b']).toEqual(['pkg-a@2.0.0']);
  });

  test('updates a dependent named like an Object property', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', {
        dependents: ['constructor'],
      }),
      constructor: packageDetails('constructor', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };

    const { versionSpecifiersToUpdate, dependencyUpdateMessages } =
      getDependencyUpdates(
        { 'pkg-a': '2.0.0', constructor: '1.0.1' },
        packagesState,
        { 'pkg-a': {}, constructor: {} },
      );

    expect(versionSpecifiersToUpdate['constructor']).toEqual([
      {
        oldVersionSpecifier: '^1.0.0',
        newVersionSpecifier: '^2.0.0',
        dependencyType: 'prod',
        dependencyName: 'pkg-a',
      },
    ]);
    expect(dependencyUpdateMessages['constructor']).toEqual(['pkg-a@2.0.0']);
    expect(versionSpecifiersToUpdate['toString']).toBeUndefined();
    expect(dependencyUpdateMessages['toString']).toBeUndefined();
  });
});
