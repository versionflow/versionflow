import type { ChangesetReleasePlan } from '../../../shared/types/release.js';
import { describe, expect, test } from 'vitest';

import type { Changeset } from '../../../shared/types/changeset.js';
import type { PackagesState } from '../../../shared/types/packages-state.js';
import type { VersionflowConfig } from '@versionflow/config';
import { packageDetails } from '../../../test-support/package-details.js';
import { prepareReleasePlan } from '../prepare-release-plan.js';

const MAJOR_A: Changeset = {
  bumpType: 'major',
  changelogCategoryLabel: 'Changes',
  packages: ['pkg-a'],
  message: 'a change',
  absoluteFilePath: '/changesets/major-a.md',
};

const MINOR_B: Changeset = {
  bumpType: 'minor',
  changelogCategoryLabel: 'Features',
  packages: ['pkg-b'],
  message: 'Add a thing',
  absoluteFilePath: '/changesets/minor-b.md',
};

const MAJOR_B: Changeset = {
  bumpType: 'major',
  changelogCategoryLabel: 'Changes',
  packages: ['pkg-b'],
  message: 'a change',
  absoluteFilePath: '/changesets/major-b.md',
};

const MAJOR_X: Changeset = {
  bumpType: 'major',
  changelogCategoryLabel: 'Changes',
  packages: ['pkg-x'],
  message: 'a change',
  absoluteFilePath: '/changesets/major-x.md',
};

const MINOR_A: Changeset = {
  bumpType: 'minor',
  changelogCategoryLabel: 'Changes',
  packages: ['pkg-a'],
  message: 'a change',
  absoluteFilePath: '/changesets/minor-a.md',
};

const PATCH_B: Changeset = {
  bumpType: 'patch',
  changelogCategoryLabel: 'Changes',
  packages: ['pkg-b'],
  message: 'a change',
  absoluteFilePath: '/changesets/patch-b.md',
};

// ---------------------------------------------------------------------------
// No dependents / trivial cases
// ---------------------------------------------------------------------------

describe('No dependents / trivial cases', () => {
  test('empty direct intents produce empty results', () => {
    const result = prepareReleasePlan(
      { releaseFlows: {} },
      {},
      {},
      {},
    ).releasePlan;

    expect(result.packagesToRelease).toEqual({});
    expect(result.versionSpecifiersToUpdate).toEqual({});
  });

  test('a released package with no dependents key adds nothing beyond itself', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0'),
    };
    const result = prepareReleasePlan(
      {
        releaseFlows: {
          stable: { type: 'stable', releaseBranch: 'main', include: ['pkg-a'] },
        },
      },
      {},
      packagesState,
      { stable: { releaseStage: 'stable', changesets: [MAJOR_A] } },
    ).releasePlan;

    expect(Object.keys(result.packagesToRelease)).toEqual(['pkg-a']);
    expect(result.versionSpecifiersToUpdate).toEqual({});
  });

  test('a released package with an empty dependents array adds nothing beyond itself', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: [] }),
    };
    const result = prepareReleasePlan(
      {
        releaseFlows: {
          stable: { type: 'stable', releaseBranch: 'main', include: ['pkg-a'] },
        },
      },
      {},
      packagesState,
      { stable: { releaseStage: 'stable', changesets: [MAJOR_A] } },
    ).releasePlan;

    expect(Object.keys(result.packagesToRelease)).toEqual(['pkg-a']);
    expect(result.versionSpecifiersToUpdate).toEqual({});
  });

  test('a dependent name missing from packagesState is skipped without crashing', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-ghost'] }),
    };
    const result = prepareReleasePlan(
      {
        releaseFlows: {
          stable: {
            type: 'stable',
            releaseBranch: 'main',
            include: ['pkg-a', 'pkg-ghost'],
          },
        },
      },
      {},
      packagesState,
      { stable: { releaseStage: 'stable', changesets: [MAJOR_A] } },
    ).releasePlan;

    expect(result.packagesToRelease['pkg-ghost']).toBeUndefined();
  });

  test('a dependent missing the dependency entry back to the releasing package is skipped', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0'),
    };
    const result = prepareReleasePlan(
      {
        releaseFlows: {
          stable: {
            type: 'stable',
            releaseBranch: 'main',
            include: ['pkg-a', 'pkg-b'],
          },
        },
      },
      {},
      packagesState,
      { stable: { releaseStage: 'stable', changesets: [MAJOR_A] } },
    ).releasePlan;

    expect(result.packagesToRelease['pkg-b']).toBeUndefined();
  });

  test('a dependent named like an Object property that is in no flow is left alone', () => {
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
    const result = prepareReleasePlan(
      {
        releaseFlows: {
          stable: {
            type: 'stable',
            releaseBranch: 'main',
            include: ['pkg-a'],
          },
        },
      },
      {},
      packagesState,
      { stable: { releaseStage: 'stable', changesets: [MAJOR_A] } },
    ).releasePlan;

    expect(Object.keys(result.packagesToRelease)).toEqual(['pkg-a']);
    expect(Object.keys(result.versionSpecifiersToUpdate)).toEqual([]);
  });

  test('a dependent named like an Object property that is in the flow is released', () => {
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
    const result = prepareReleasePlan(
      {
        releaseFlows: {
          stable: {
            type: 'stable',
            releaseBranch: 'main',
            include: ['pkg-a', 'constructor'],
          },
        },
      },
      {},
      packagesState,
      { stable: { releaseStage: 'stable', changesets: [MAJOR_A] } },
    ).releasePlan;

    expect(result.packagesToRelease['constructor']?.newVersion).toBe('1.0.1');
    expect(result.versionSpecifiersToUpdate['constructor']).toEqual([
      {
        oldVersionSpecifier: '^1.0.0',
        newVersionSpecifier: '^2.0.0',
        dependencyType: 'prod',
        dependencyName: 'pkg-a',
      },
    ]);
  });
});

// ---------------------------------------------------------------------------
// Skipping already-released packages
// ---------------------------------------------------------------------------

describe('Skipping already-released packages', () => {
  test('a dependent with its own direct intent is not overwritten by the propagation step', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };
    const result = prepareReleasePlan(
      {
        releaseFlows: {
          stable: {
            type: 'stable',
            releaseBranch: 'main',
            include: ['pkg-a', 'pkg-b'],
          },
        },
      },
      {},
      packagesState,
      { stable: { releaseStage: 'stable', changesets: [MAJOR_A, MINOR_B] } },
    ).releasePlan;

    // pkg-a's major bump breaks pkg-b's ^1.0.0, which would normally force a
    // patch bump (1.0.1). Because pkg-b already carries its own intent, that
    // intent's bump type (minor -> 1.1.0) must win instead.
    expect(result.packagesToRelease['pkg-b']?.newVersion).toBe('1.1.0');
    expect(
      result.packagesToRelease['pkg-b']?.releaseMessagesPerCategory,
    ).toEqual({
      Features: ['Add a thing'],
      'Dependency updates': ['pkg-a@2.0.0'],
    });
  });

  test('a dependent reachable from two releasing packages is bumped exactly once, not stacked', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-c'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', { dependents: ['pkg-c'] }),
      'pkg-c': packageDetails('pkg-c', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
          'pkg-b': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };
    const result = prepareReleasePlan(
      {
        releaseFlows: {
          stable: {
            type: 'stable',
            releaseBranch: 'main',
            include: ['pkg-a', 'pkg-b', 'pkg-c'],
          },
        },
      },
      {},
      packagesState,
      { stable: { releaseStage: 'stable', changesets: [MAJOR_A, MAJOR_B] } },
    ).releasePlan;

    // A single patch (1.0.0 -> 1.0.1), not one per releasing dependency.
    expect(result.packagesToRelease['pkg-c']?.newVersion).toBe('1.0.1');
  });

  test('a dependent of two releasing packages collects a dependency-update line for each', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-x': packageDetails('pkg-x', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
          'pkg-x': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };
    const result = prepareReleasePlan(
      {
        releaseFlows: {
          stable: {
            type: 'stable',
            releaseBranch: 'main',
            include: ['pkg-a', 'pkg-x', 'pkg-b'],
          },
        },
      },
      {},
      packagesState,
      { stable: { releaseStage: 'stable', changesets: [MAJOR_A, MAJOR_X] } },
    ).releasePlan;

    expect(
      result.packagesToRelease['pkg-b']?.releaseMessagesPerCategory[
        'Dependency updates'
      ],
    ).toEqual(expect.arrayContaining(['pkg-a@2.0.0', 'pkg-x@2.0.0']));
    expect(
      result.packagesToRelease['pkg-b']?.releaseMessagesPerCategory[
        'Dependency updates'
      ],
    ).toHaveLength(2);
  });
});

// ---------------------------------------------------------------------------
// versionSpecifiersToUpdate shape
// ---------------------------------------------------------------------------

describe('versionSpecifiersToUpdate shape', () => {
  test('two entries for same dependent when it depends on two packages with broken ranges', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-c'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', { dependents: ['pkg-c'] }),
      'pkg-c': packageDetails('pkg-c', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
          'pkg-b': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };
    const result = prepareReleasePlan(
      {
        releaseFlows: {
          stable: {
            type: 'stable',
            releaseBranch: 'main',
            include: ['pkg-a', 'pkg-b', 'pkg-c'],
          },
        },
      },
      {},
      packagesState,
      { stable: { releaseStage: 'stable', changesets: [MAJOR_A, MAJOR_B] } },
    ).releasePlan;

    expect(result.versionSpecifiersToUpdate['pkg-c']).toHaveLength(2);
  });

  test.each([
    ['prod' as const],
    ['dev' as const],
    ['peer' as const],
    ['optional' as const],
  ])(
    'dependency type %s produces a specifier update entry when range is broken',
    (type) => {
      const packagesState: PackagesState = {
        'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
        'pkg-b': packageDetails('pkg-b', '1.0.0', {
          dependencies: { 'pkg-a': [{ type, versionSpecifier: '^1.0.0' }] },
        }),
      };
      const result = prepareReleasePlan(
        {
          releaseFlows: {
            stable: {
              type: 'stable',
              releaseBranch: 'main',
              include: ['pkg-a', 'pkg-b'],
            },
          },
        },
        {},
        packagesState,
        { stable: { releaseStage: 'stable', changesets: [MAJOR_A] } },
      ).releasePlan;

      expect(result.versionSpecifiersToUpdate['pkg-b']).toHaveLength(1);
    },
  );
});

// ---------------------------------------------------------------------------
// Recursive / transitive chains
// ---------------------------------------------------------------------------

describe('Recursive / transitive chains', () => {
  test('linear A -> B -> C — cascade stops once a hop stays within range', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
        dependents: ['pkg-c'],
      }),
      'pkg-c': packageDetails('pkg-c', '1.0.0', {
        dependencies: {
          'pkg-b': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };
    // pkg-a bumped to 2.0.0 breaks pkg-b's ^1.0.0 -> pkg-b patch-bumped to
    // 1.0.1, which still satisfies pkg-c's ^1.0.0, so pkg-c is left alone
    // and the cascade stops at pkg-b.
    const result = prepareReleasePlan(
      {
        releaseFlows: {
          stable: {
            type: 'stable',
            releaseBranch: 'main',
            include: ['pkg-a', 'pkg-b', 'pkg-c'],
          },
        },
      },
      {},
      packagesState,
      { stable: { releaseStage: 'stable', changesets: [MAJOR_A] } },
    ).releasePlan;

    expect(result.packagesToRelease['pkg-b']?.newVersion).toBe('1.0.1');
    expect(result.packagesToRelease['pkg-c']).toBeUndefined();
  });

  test('linear chain — nothing bumped when the first hop stays within range', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
        dependents: ['pkg-c'],
      }),
      'pkg-c': packageDetails('pkg-c', '1.0.0', {
        dependencies: {
          'pkg-b': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };
    // pkg-a's new version (minor -> 1.1.0) still satisfies pkg-b's ^1.0.0,
    // so pkg-b is never scheduled, and pkg-c — only reachable through pkg-b
    // — is never even evaluated.
    const result = prepareReleasePlan(
      {
        releaseFlows: {
          stable: {
            type: 'stable',
            releaseBranch: 'main',
            include: ['pkg-a', 'pkg-b', 'pkg-c'],
          },
        },
      },
      {},
      packagesState,
      { stable: { releaseStage: 'stable', changesets: [MINOR_A] } },
    ).releasePlan;

    expect(result.versionSpecifiersToUpdate['pkg-b']).toBeUndefined();
    expect(result.versionSpecifiersToUpdate['pkg-c']).toBeUndefined();
    expect(result.packagesToRelease['pkg-b']).toBeUndefined();
    expect(result.packagesToRelease['pkg-c']).toBeUndefined();
  });

  test('diamond A -> B -> D and A -> C -> D — D is released once from two broken edges', () => {
    // pkg-d pins both pkg-b and pkg-c with exact versions, so the patch
    // bumps cascading from A's release break pkg-d's range from both edges;
    // it must still get a single, consistent release record.
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', {
        dependents: ['pkg-b', 'pkg-c'],
      }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
        dependents: ['pkg-d'],
      }),
      'pkg-c': packageDetails('pkg-c', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
        dependents: ['pkg-d'],
      }),
      'pkg-d': packageDetails('pkg-d', '1.0.0', {
        dependencies: {
          'pkg-b': [{ type: 'prod', versionSpecifier: '1.0.0' }],
          'pkg-c': [{ type: 'prod', versionSpecifier: '1.0.0' }],
        },
      }),
    };
    const result = prepareReleasePlan(
      {
        releaseFlows: {
          stable: {
            type: 'stable',
            releaseBranch: 'main',
            include: ['pkg-a', 'pkg-b', 'pkg-c', 'pkg-d'],
          },
        },
      },
      {},
      packagesState,
      { stable: { releaseStage: 'stable', changesets: [MAJOR_A] } },
    ).releasePlan;

    expect(result.packagesToRelease['pkg-d']?.newVersion).toBe('1.0.1');
    expect(result.versionSpecifiersToUpdate['pkg-d']).toHaveLength(2);
  });

  test('fan-out: A with dependents B and C — both bumped', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', {
        dependents: ['pkg-b', 'pkg-c'],
      }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
      'pkg-c': packageDetails('pkg-c', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };
    const result = prepareReleasePlan(
      {
        releaseFlows: {
          stable: {
            type: 'stable',
            releaseBranch: 'main',
            include: ['pkg-a', 'pkg-b', 'pkg-c'],
          },
        },
      },
      {},
      packagesState,
      { stable: { releaseStage: 'stable', changesets: [MAJOR_A] } },
    ).releasePlan;

    expect(result.packagesToRelease['pkg-b']?.newVersion).toBe('1.0.1');
    expect(result.packagesToRelease['pkg-c']?.newVersion).toBe('1.0.1');
  });

  test('multiple direct releases — each independent dependent is bumped', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-c'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', { dependents: ['pkg-d'] }),
      'pkg-c': packageDetails('pkg-c', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
      'pkg-d': packageDetails('pkg-d', '1.0.0', {
        dependencies: {
          'pkg-b': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };
    const result = prepareReleasePlan(
      {
        releaseFlows: {
          stable: {
            type: 'stable',
            releaseBranch: 'main',
            include: ['pkg-a', 'pkg-b', 'pkg-c', 'pkg-d'],
          },
        },
      },
      {},
      packagesState,
      { stable: { releaseStage: 'stable', changesets: [MAJOR_A, MAJOR_B] } },
    ).releasePlan;

    expect(result.packagesToRelease['pkg-c']?.newVersion).toBe('1.0.1');
    expect(result.packagesToRelease['pkg-d']?.newVersion).toBe('1.0.1');
  });

  test('chain with specifier updates: A breaks B range, B new version breaks C range too', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
        dependents: ['pkg-c'],
      }),
      'pkg-c': packageDetails('pkg-c', '2.0.0', {
        dependencies: {
          'pkg-b': [{ type: 'prod', versionSpecifier: '1.0.0' }],
        },
      }),
    };
    const result = prepareReleasePlan(
      {
        releaseFlows: {
          stable: {
            type: 'stable',
            releaseBranch: 'main',
            include: ['pkg-a', 'pkg-b', 'pkg-c'],
          },
        },
      },
      {},
      packagesState,
      { stable: { releaseStage: 'stable', changesets: [MAJOR_A] } },
    ).releasePlan;

    expect(result.packagesToRelease['pkg-b']?.newVersion).toBe('1.0.1');
    expect(result.packagesToRelease['pkg-c']?.newVersion).toBe('2.0.1');
    expect(result.versionSpecifiersToUpdate['pkg-b']).toEqual([
      expect.objectContaining({ newVersionSpecifier: '^2.0.0' }),
    ]);
    expect(result.versionSpecifiersToUpdate['pkg-c']).toEqual([
      expect.objectContaining({ newVersionSpecifier: '1.0.1' }),
    ]);
  });
});

// ---------------------------------------------------------------------------
// Scope filtering — a flow's `include` determines the PackageFlowMap
// ---------------------------------------------------------------------------

describe('Scope filtering — flow include', () => {
  test('a dependent outside every releasing flow is not bumped, and its specifier is untouched', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };
    const result = prepareReleasePlan(
      {
        releaseFlows: {
          stable: { type: 'stable', releaseBranch: 'main', include: ['pkg-a'] },
        },
      },
      {},
      packagesState,
      { stable: { releaseStage: 'stable', changesets: [MAJOR_A] } },
    ).releasePlan;

    expect(result.packagesToRelease['pkg-b']).toBeUndefined();
    expect(result.versionSpecifiersToUpdate['pkg-b']).toBeUndefined();
  });

  test('a transitive dependent (C) out of scope is skipped even when the middle package (B) is in scope', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
        dependents: ['pkg-c'],
      }),
      'pkg-c': packageDetails('pkg-c', '1.0.0', {
        dependencies: {
          'pkg-b': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };
    const result = prepareReleasePlan(
      {
        releaseFlows: {
          stable: {
            type: 'stable',
            releaseBranch: 'main',
            include: ['pkg-a', 'pkg-b'],
          },
        },
      },
      {},
      packagesState,
      { stable: { releaseStage: 'stable', changesets: [MAJOR_A] } },
    ).releasePlan;

    expect(result.packagesToRelease['pkg-b']?.newVersion).toBe('1.0.1');
    expect(result.packagesToRelease['pkg-c']).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// prereleaseTag per dependent's own flow
//
// A package takes the `prereleaseTag` of the changesets release plan entry of
// the flow whose `include` lists it, so a dependent in a different flow from
// its dependency has its own flow entry here.
// ---------------------------------------------------------------------------

describe("prereleaseTag per dependent's own flow", () => {
  test('a dependent in a next prerelease flow gets a prerelease bump (1.0.0 -> 1.1.0-next.0)', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };
    // pkg-a's major bump breaks pkg-b's ^1.0.0, so pkg-b is scheduled for a
    // patch release, but pkg-b's flow carries the `next` prerelease tag.
    const result = prepareReleasePlan(
      {
        releaseFlows: {
          stable: { type: 'stable', releaseBranch: 'main', include: ['pkg-a'] },
          next: {
            type: 'prerelease',
            stableReleaseBranch: 'main',
            prereleaseStages: {
              next: { tag: 'next', releaseBranch: 'release/next' },
            },
            include: ['pkg-b'],
          },
        },
      },
      {},
      packagesState,
      {
        stable: { releaseStage: 'stable', changesets: [MAJOR_A] },
        next: { releaseStage: 'next', prereleaseTag: 'next', changesets: [] },
      },
    ).releasePlan;

    expect(result.packagesToRelease['pkg-b']?.newVersion).toBe('1.1.0-next.0');
  });

  test('a dependent in a stable flow gets a plain patch bump even when the dependency is in a prerelease flow', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };
    // pkg-a is itself in a prerelease flow: 1.0.0 + major + tag `next` is
    // 2.0.0-next.0, which still breaks pkg-b's ^1.0.0 (semver rejects a
    // prerelease against a range with none). pkg-b belongs to a stable flow.
    const result = prepareReleasePlan(
      {
        releaseFlows: {
          next: {
            type: 'prerelease',
            stableReleaseBranch: 'main',
            prereleaseStages: {
              next: { tag: 'next', releaseBranch: 'release/next' },
            },
            include: ['pkg-a'],
          },
          stable: { type: 'stable', releaseBranch: 'main', include: ['pkg-b'] },
        },
      },
      {},
      packagesState,
      {
        next: {
          releaseStage: 'next',
          prereleaseTag: 'next',
          changesets: [MAJOR_A],
        },
        stable: { releaseStage: 'stable', changesets: [] },
      },
    ).releasePlan;

    expect(result.packagesToRelease['pkg-b']?.newVersion).toBe('1.0.1');
  });

  test('fan-out: two dependents in different flows each get the right version', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', {
        dependents: ['pkg-b', 'pkg-c'],
      }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
      'pkg-c': packageDetails('pkg-c', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };
    const result = prepareReleasePlan(
      {
        releaseFlows: {
          stable: {
            type: 'stable',
            releaseBranch: 'main',
            include: ['pkg-a', 'pkg-c'],
          },
          next: {
            type: 'prerelease',
            stableReleaseBranch: 'main',
            prereleaseStages: {
              next: { tag: 'next', releaseBranch: 'release/next' },
            },
            include: ['pkg-b'],
          },
        },
      },
      {},
      packagesState,
      {
        stable: { releaseStage: 'stable', changesets: [MAJOR_A] },
        next: { releaseStage: 'next', prereleaseTag: 'next', changesets: [] },
      },
    ).releasePlan;

    expect(result.packagesToRelease['pkg-b']?.newVersion).toBe('1.1.0-next.0');
    expect(result.packagesToRelease['pkg-c']?.newVersion).toBe('1.0.1');
  });

  test('transitive chain: each package uses its own flow tag', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
        dependents: ['pkg-c'],
      }),
      'pkg-c': packageDetails('pkg-c', '1.0.0', {
        dependencies: {
          'pkg-b': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };
    const result = prepareReleasePlan(
      {
        releaseFlows: {
          stable: { type: 'stable', releaseBranch: 'main', include: ['pkg-a'] },
          next: {
            type: 'prerelease',
            stableReleaseBranch: 'main',
            prereleaseStages: {
              next: { tag: 'next', releaseBranch: 'release/next' },
            },
            include: ['pkg-b'],
          },
          beta: {
            type: 'prerelease',
            stableReleaseBranch: 'main',
            prereleaseStages: {
              beta: { tag: 'beta', releaseBranch: 'release/beta' },
            },
            include: ['pkg-c'],
          },
        },
      },
      {},
      packagesState,
      {
        stable: { releaseStage: 'stable', changesets: [MAJOR_A] },
        next: { releaseStage: 'next', prereleaseTag: 'next', changesets: [] },
        beta: { releaseStage: 'beta', prereleaseTag: 'beta', changesets: [] },
      },
    ).releasePlan;

    expect(result.packagesToRelease['pkg-b']?.newVersion).toBe('1.1.0-next.0');
    expect(result.packagesToRelease['pkg-c']?.newVersion).toBe('1.1.0-beta.0');
  });
});

// ---------------------------------------------------------------------------
// Same-version packages: a batch dragged in by a dependent bump, whose own
// dependents are then evaluated against the synced version.
// ---------------------------------------------------------------------------

describe('Batch propagation composed with dependent propagation', () => {
  test("a dependent bump on one batch member drags its batch-mate along, and the mate's own dependents are evaluated against the synced version", () => {
    const packagesState: PackagesState = {
      'pkg-x': packageDetails('pkg-x', '1.0.0', {
        dependents: ['pkg-linked-1'],
      }),
      // pkg-linked-1 and pkg-linked-2 are a same-version batch. Neither has
      // a changeset of its own — pkg-linked-1 is only pulled in because it
      // depends on pkg-x.
      'pkg-linked-1': packageDetails('pkg-linked-1', '1.0.0', {
        dependencies: {
          'pkg-x': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
      'pkg-linked-2': packageDetails('pkg-linked-2', '1.0.0', {
        dependents: ['pkg-c'],
      }),
      // pkg-c pins pkg-linked-2 exactly, so it only breaks once
      // pkg-linked-2 is dragged onto the synced (patch-bumped) version.
      'pkg-c': packageDetails('pkg-c', '1.0.0', {
        dependencies: {
          'pkg-linked-2': [{ type: 'prod', versionSpecifier: '1.0.0' }],
        },
      }),
    };

    const result = prepareReleasePlan(
      {
        releaseFlows: {
          stable: {
            type: 'stable',
            releaseBranch: 'main',
            include: ['pkg-x', 'pkg-linked-1', 'pkg-linked-2', 'pkg-c'],
            sameVersionPackages: [['pkg-linked-1', 'pkg-linked-2']],
          },
        },
      },
      {},
      packagesState,
      { stable: { releaseStage: 'stable', changesets: [MAJOR_X] } },
    ).releasePlan;

    // pkg-x 1.0.0 -> 2.0.0 breaks pkg-linked-1's ^1.0.0, forcing a patch
    // intent (dependent propagation).
    expect(result.packagesToRelease['pkg-linked-1']?.newVersion).toBe('1.0.1');
    // pkg-linked-2 has no direct reason of its own to release, but the
    // batch sync gives it the same patch bump and hence the same version
    // as its linked mate.
    expect(result.packagesToRelease['pkg-linked-2']?.newVersion).toBe('1.0.1');
    // pkg-c is pinned to pkg-linked-2's exact old version, which the
    // *synced* version breaks, so pkg-c is bumped too — evaluated against
    // the version the batch produced, not against pkg-linked-2's untouched
    // starting version.
    expect(result.packagesToRelease['pkg-c']?.newVersion).toBe('1.0.1');
    expect(result.versionSpecifiersToUpdate['pkg-c']).toEqual([
      expect.objectContaining({ newVersionSpecifier: '1.0.1' }),
    ]);
  });
});

// ---------------------------------------------------------------------------
// Package bumps
// ---------------------------------------------------------------------------

describe('package bumps', () => {
  test('a package named in a changeset still records the dependency reason when its dependency leaves its range', () => {
    const config: VersionflowConfig = {
      releaseFlows: {
        stable: {
          type: 'stable',
          releaseBranch: 'main',
          include: ['pkg-a', 'pkg-b'],
        },
      },
    };
    const changesetsReleasePlan: ChangesetReleasePlan = {
      stable: { releaseStage: 'stable', changesets: [MAJOR_A, PATCH_B] },
    };

    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };

    const { packageBumps } = prepareReleasePlan(
      config,
      {},
      packagesState,
      changesetsReleasePlan,
    );

    expect(packageBumps).toEqual({
      'pkg-a': { bumpType: 'major', reasons: ['changeset'] },
      'pkg-b': { bumpType: 'patch', reasons: ['changeset', 'dependency'] },
    });
  });
});

describe('the changesets release plan', () => {
  test('is returned with the release plan', () => {
    const prepared = prepareReleasePlan(
      {
        releaseFlows: {
          stable: { type: 'stable', releaseBranch: 'main', include: ['pkg-a'] },
        },
      },
      {},
      { 'pkg-a': packageDetails('pkg-a', '1.0.0') },
      { stable: { releaseStage: 'stable', changesets: [MINOR_A] } },
    );

    expect(prepared.changesetsReleasePlan).toEqual({
      stable: {
        releaseStage: 'stable',
        changesets: [
          {
            bumpType: 'minor',
            changelogCategoryLabel: 'Changes',
            packages: ['pkg-a'],
            message: 'a change',
            absoluteFilePath: '/changesets/minor-a.md',
          },
        ],
      },
    });
  });
});
