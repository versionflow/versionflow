import { beforeEach, describe, expect, test } from 'vitest';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

import type { PackagesState } from '../../../shared/types/packages-state.js';
import type { ReleasePlan } from '../../../shared/types/release.js';
import path from 'node:path';
import { updatePkgJsonFiles } from '../update-pkg-json-files.js';
import { createTempDir } from '../../../test-support/create-temp-dir.js';

describe('updatePkgJsonFiles', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await createTempDir();
  });

  test('applies updates for the same dependency in different fields', async () => {
    const packageJson = {
      name: 'pkg-b',
      version: '1.0.0',
      dependencies: { 'pkg-a': '^1.0.0' },
      devDependencies: { 'pkg-a': 'workspace:~1.0.0' },
      peerDependencies: { 'pkg-a': '>=1.0.0' },
    };
    await writeFile(
      path.join(dir, 'package.json'),
      JSON.stringify(packageJson, null, 2) + '\n',
    );

    const packagesState: PackagesState = {
      'pkg-b': {
        packageJson: structuredClone(packageJson),
        dependencies: {
          'pkg-a': [
            { type: 'prod', versionSpecifier: '^1.0.0' },
            { type: 'dev', versionSpecifier: 'workspace:~1.0.0' },
            { type: 'peer', versionSpecifier: '>=1.0.0' },
          ],
        },
        absoluteDirPath: dir,
      },
    };

    const releasePlan: ReleasePlan = {
      packagesToRelease: {},
      versionSpecifiersToUpdate: {
        'pkg-b': [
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
        ],
      },
      changesetPathsToRemove: [],
      updatedFlowStates: {},
    };

    await updatePkgJsonFiles(releasePlan, packagesState, {});

    const written: unknown = JSON.parse(
      await readFile(path.join(dir, 'package.json'), 'utf-8'),
    );

    expect(written).toEqual({
      ...packageJson,
      dependencies: { 'pkg-a': '^2.0.0' },
      devDependencies: { 'pkg-a': 'workspace:~2.0.0' },
      peerDependencies: { 'pkg-a': '>=1.0.0' },
    });
  });

  /** Two packages on disk and in a packages state: pkg-a, and pkg-b on it. */
  async function twoPackages(): Promise<PackagesState> {
    const packagesState: PackagesState = {};

    for (const [name, dependencies] of [
      ['pkg-a', undefined],
      ['pkg-b', { 'pkg-a': '^1.0.0' }],
    ] as const) {
      const pkgDir = path.join(dir, name);
      const packageJson = {
        name,
        version: '1.0.0',
        ...(dependencies ? { dependencies: { ...dependencies } } : {}),
      };
      await mkdir(pkgDir);
      await writeFile(
        path.join(pkgDir, 'package.json'),
        JSON.stringify(packageJson, null, 2) + '\n',
      );
      packagesState[name] = {
        packageJson,
        dependencies: dependencies
          ? { 'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }] }
          : {},
        absoluteDirPath: pkgDir,
      };
    }

    return packagesState;
  }

  function releaseInfo(pkgDir: string, newVersion: string) {
    return {
      oldVersion: '1.0.0',
      newVersion,
      pkgJsonAbsolutePath: path.join(pkgDir, 'package.json'),
      changelogAbsolutePath: path.join(pkgDir, 'CHANGELOG.md'),
      releaseMessagesPerCategory: {},
    };
  }

  test('leaves the packages state it was given unchanged', async () => {
    const packagesState = await twoPackages();
    const before = structuredClone(packagesState);

    await updatePkgJsonFiles(
      {
        packagesToRelease: {
          'pkg-a': releaseInfo(path.join(dir, 'pkg-a'), '2.0.0'),
          'pkg-b': releaseInfo(path.join(dir, 'pkg-b'), '1.0.1'),
        },
        versionSpecifiersToUpdate: {
          'pkg-b': [
            {
              oldVersionSpecifier: '^1.0.0',
              newVersionSpecifier: '^2.0.0',
              dependencyType: 'prod',
              dependencyName: 'pkg-a',
            },
          ],
        },
        changesetPathsToRemove: [],
        updatedFlowStates: {},
      },
      packagesState,
      {},
    );

    expect(packagesState).toEqual(before);
    expect(
      JSON.parse(
        await readFile(path.join(dir, 'pkg-b', 'package.json'), 'utf-8'),
      ),
    ).toEqual({
      name: 'pkg-b',
      version: '1.0.1',
      dependencies: { 'pkg-a': '^2.0.0' },
    });
  });

  test('leaves the packages state unchanged when it fails part-way', async () => {
    const packagesState = await twoPackages();
    const before = structuredClone(packagesState);

    // pkg-a is written; pkg-b gets its version, then fails on a dependency
    // it does not have.
    await expect(
      updatePkgJsonFiles(
        {
          packagesToRelease: {
            'pkg-a': releaseInfo(path.join(dir, 'pkg-a'), '2.0.0'),
            'pkg-b': releaseInfo(path.join(dir, 'pkg-b'), '1.0.1'),
          },
          versionSpecifiersToUpdate: {
            'pkg-b': [
              {
                oldVersionSpecifier: '^1.0.0',
                newVersionSpecifier: '^2.0.0',
                dependencyType: 'dev',
                dependencyName: 'pkg-a',
              },
            ],
          },
          changesetPathsToRemove: [],
          updatedFlowStates: {},
        },
        packagesState,
        {},
      ),
    ).rejects.toThrow('Expected package pkg-b to have dev dependency');

    expect(packagesState).toEqual(before);
  });
});
