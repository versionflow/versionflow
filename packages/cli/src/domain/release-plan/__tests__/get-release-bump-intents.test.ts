import { describe, expect, test } from 'vitest';

import type { PackageFlowMap } from '../../../shared/types/release.js';
import type { PackagesState } from '../../../shared/types/packages-state.js';
import type { SameVersionBatch } from '../same-version-batch.js';
import { getReleaseBumpIntents } from '../get-release-bump-intents.js';
import { packageDetails } from '../../../test-support/package-details.js';
import { plan } from './plan.js';

const FLOWS: PackageFlowMap = {
  'pkg-a': {},
  'pkg-b': {},
  'pkg-c': {},
  'pkg-d': {},
};

describe('getReleaseBumpIntents', () => {
  test('a dependent bump on one member syncs its batch, and the batch propagates on', () => {
    // pkg-a is released; pkg-b depends on it and is in a batch with pkg-c;
    // pkg-d pins pkg-c exactly.
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '2.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
      'pkg-c': packageDetails('pkg-c', '2.0.0', { dependents: ['pkg-d'] }),
      'pkg-d': packageDetails('pkg-d', '1.0.0', {
        dependencies: {
          'pkg-c': [{ type: 'prod', versionSpecifier: '2.0.0' }],
        },
      }),
    };

    const batches: SameVersionBatch[] = [
      { flowName: 'stable', batchIndex: 0, packages: ['pkg-b', 'pkg-c'] },
    ];

    const intents = getReleaseBumpIntents(
      plan([
        {
          bumpType: 'major',
          changelogCategoryLabel: 'Breaking',
          packages: ['pkg-a'],
          message: 'Break a thing',
          absoluteFilePath: '/repo/.versionflow/stable/one.md',
        },
      ]),
      packagesState,
      FLOWS,
      batches,
    );

    // pkg-a 1.0.0 -> 2.0.0 breaks pkg-b's ^1.0.0, so pkg-b gets a patch bump.
    expect(intents['pkg-b']?.bumpType).toBe('patch');
    // pkg-c is in pkg-b's batch, so it syncs even though nothing named it.
    expect(intents['pkg-c']?.bumpType).toBe('patch');
    // pkg-c 2.0.0 -> 2.0.1 breaks pkg-d's pin, so pkg-d is bumped too.
    expect(intents['pkg-d']?.bumpType).toBe('patch');
  });

  test('an escalated batch bump breaks a range the unescalated one would not have', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0'),
      'pkg-b': packageDetails('pkg-b', '1.0.0', { dependents: ['pkg-c'] }),
      'pkg-c': packageDetails('pkg-c', '1.0.0', {
        dependencies: {
          'pkg-b': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };

    const batches: SameVersionBatch[] = [
      { flowName: 'stable', batchIndex: 0, packages: ['pkg-a', 'pkg-b'] },
    ];

    const intents = getReleaseBumpIntents(
      plan([
        {
          bumpType: 'major',
          changelogCategoryLabel: 'Breaking',
          packages: ['pkg-a'],
          message: 'Break a thing',
          absoluteFilePath: '/repo/.versionflow/stable/one.md',
        },
      ]),
      packagesState,
      FLOWS,
      batches,
    );

    // pkg-b syncs to major -> 2.0.0, which leaves pkg-c's ^1.0.0.
    expect(intents['pkg-b']?.bumpType).toBe('major');
    expect(intents['pkg-c']?.bumpType).toBe('patch');
  });

  test('direct intents survive untouched when there is nothing to propagate', () => {
    const intents = getReleaseBumpIntents(
      plan([
        {
          bumpType: 'minor',
          changelogCategoryLabel: 'Features',
          packages: ['pkg-a'],
          message: 'Add a thing',
          absoluteFilePath: '/repo/.versionflow/stable/one.md',
        },
      ]),
      { 'pkg-a': packageDetails('pkg-a', '1.0.0') },
      FLOWS,
      [],
    );

    expect(intents).toEqual({
      'pkg-a': {
        bumpType: 'minor',
        messagesPerCategory: { Features: ['Add a thing'] },
      },
    });
  });

  test('handles no changesets', () => {
    expect(getReleaseBumpIntents(plan([]), {}, FLOWS, [])).toEqual({});
  });

  test('a chain of 200 same-version batches, each pinned by the next, is bumped to its far end', () => {
    // Chain of CHAIN_LENGTH batches, each [`chain-a-{i}`, `chain-b-{i}`].
    // `chain-b-{i}` is exact-pin-depended-on by `chain-a-{i+1}`, so syncing
    // batch i always breaks that pin and forces the next batch to move.
    const CHAIN_LENGTH = 200;

    const packagesState: PackagesState = {};
    const batches: SameVersionBatch[] = [];
    const chainFlows: PackageFlowMap = {};

    for (let i = 0; i < CHAIN_LENGTH; i++) {
      const aName = `chain-a-${String(i)}`;
      const bName = `chain-b-${String(i)}`;

      packagesState[aName] = packageDetails(
        aName,
        '1.0.0',
        i === 0
          ? {}
          : {
              dependencies: {
                [`chain-b-${String(i - 1)}`]: [
                  { type: 'prod', versionSpecifier: '1.0.0' },
                ],
              },
            },
      );
      packagesState[bName] = packageDetails(bName, '1.0.0', {
        dependents:
          i < CHAIN_LENGTH - 1 ? [`chain-a-${String(i + 1)}`] : undefined,
      });

      batches.push({
        flowName: 'stable',
        batchIndex: i,
        packages: [aName, bName],
      });
      chainFlows[aName] = {};
      chainFlows[bName] = {};
    }

    const intents = getReleaseBumpIntents(
      plan([
        {
          bumpType: 'patch',
          changelogCategoryLabel: 'Fixes',
          packages: ['chain-a-0'],
          message: 'Kick off the chain',
          absoluteFilePath: '/repo/.versionflow/stable/one.md',
        },
      ]),
      packagesState,
      chainFlows,
      batches,
    );

    expect(intents[`chain-a-${String(CHAIN_LENGTH - 1)}`]?.bumpType).toBe(
      'patch',
    );
    expect(intents[`chain-b-${String(CHAIN_LENGTH - 1)}`]?.bumpType).toBe(
      'patch',
    );
  });
});
