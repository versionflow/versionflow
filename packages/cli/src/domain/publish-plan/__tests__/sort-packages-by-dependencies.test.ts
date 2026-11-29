import { describe, expect, test } from 'vitest';

import type {
  DependencyDetails,
  PackagesState,
} from '../../../shared/types/packages-state.js';
import { sortPackagesByDependencies } from '../sort-packages-by-dependencies.js';
import { packageDetails } from '../../../test-support/package-details.js';

const PROD_EDGE: DependencyDetails[] = [
  { type: 'prod', versionSpecifier: '1.0.0' },
];

/** The order, failing the test on a cycle. */
function sortedOrThrow(
  result: ReturnType<typeof sortPackagesByDependencies>,
): string[] {
  if ('cycleAt' in result) {
    throw new Error(`unexpected cycle at ${result.cycleAt}`);
  }
  return result.sorted;
}

describe('sortPackagesByDependencies', () => {
  test('orders a dependency before its dependent', () => {
    const state: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0'),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: { 'pkg-a': PROD_EDGE },
      }),
    };

    expect(sortPackagesByDependencies(['pkg-b', 'pkg-a'], state)).toEqual({
      sorted: ['pkg-a', 'pkg-b'],
    });
  });

  test('ignores dependencies that are not in the publish set', () => {
    const state: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', {
        dependencies: { 'external-lib': PROD_EDGE },
      }),
    };

    expect(sortPackagesByDependencies(['pkg-a'], state)).toEqual({
      sorted: ['pkg-a'],
    });
  });

  test('handles a chain across three packages', () => {
    const state: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0'),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: { 'pkg-a': PROD_EDGE },
      }),
      'pkg-c': packageDetails('pkg-c', '1.0.0', {
        dependencies: { 'pkg-b': PROD_EDGE },
      }),
    };

    expect(
      sortPackagesByDependencies(['pkg-c', 'pkg-b', 'pkg-a'], state),
    ).toEqual({ sorted: ['pkg-a', 'pkg-b', 'pkg-c'] });
  });

  test('handles a diamond dependency (two packages sharing one dependency, both depended on by a fourth)', () => {
    const state: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0'),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: { 'pkg-a': PROD_EDGE },
      }),
      'pkg-c': packageDetails('pkg-c', '1.0.0', {
        dependencies: { 'pkg-a': PROD_EDGE },
      }),
      'pkg-d': packageDetails('pkg-d', '1.0.0', {
        dependencies: { 'pkg-b': PROD_EDGE, 'pkg-c': PROD_EDGE },
      }),
    };

    const result = sortedOrThrow(
      sortPackagesByDependencies(['pkg-d', 'pkg-c', 'pkg-b', 'pkg-a'], state),
    );

    expect(result).toHaveLength(4);
    expect(new Set(result).size).toBe(4);
    expect(result).toEqual(
      expect.arrayContaining(['pkg-a', 'pkg-b', 'pkg-c', 'pkg-d']),
    );

    expect(result.indexOf('pkg-a')).toBeLessThan(result.indexOf('pkg-b'));
    expect(result.indexOf('pkg-a')).toBeLessThan(result.indexOf('pkg-c'));
    expect(result.indexOf('pkg-b')).toBeLessThan(result.indexOf('pkg-d'));
    expect(result.indexOf('pkg-c')).toBeLessThan(result.indexOf('pkg-d'));
  });

  test('orders a deep graph of 16 packages with diamonds, cross-layer edges, and out-of-set deps', () => {
    // Layered graph: bases → mid tiers → two converging branches → a final root.
    // "external-lib" is deliberately outside the publish set and must be ignored.
    const graph: Record<string, string[]> = {
      'pkg-01': [],
      'pkg-02': [],
      'pkg-03': ['pkg-01'],
      'pkg-04': ['pkg-01', 'pkg-02'],
      'pkg-05': ['pkg-02'],
      'pkg-06': ['pkg-03', 'pkg-04'],
      'pkg-07': ['pkg-04', 'pkg-05'],
      'pkg-08': ['pkg-03'],
      'pkg-09': ['pkg-06', 'pkg-07'],
      'pkg-10': ['pkg-07', 'pkg-08'],
      'pkg-11': ['pkg-09'],
      'pkg-12': ['pkg-09', 'pkg-10'],
      'pkg-13': ['pkg-11', 'pkg-12', 'external-lib'],
      'pkg-14': ['pkg-05', 'pkg-12'],
      'pkg-15': ['pkg-13', 'pkg-14'],
      'pkg-16': ['pkg-01', 'pkg-15'],
    };

    const state: PackagesState = Object.fromEntries(
      Object.entries(graph).map(([name, deps]) => [
        name,
        packageDetails(name, '1.0.0', {
          dependencies: Object.fromEntries(deps.map((dep) => [dep, PROD_EDGE])),
        }),
      ]),
    );

    // Feed the names in reverse order so a correct result cannot come from
    // simply preserving the input order.
    const names = Object.keys(graph).reverse();
    const result = sortedOrThrow(sortPackagesByDependencies(names, state));

    expect(result).toHaveLength(16);
    expect(new Set(result).size).toBe(16);
    expect(result).toEqual(expect.arrayContaining(Object.keys(graph)));

    for (const [name, deps] of Object.entries(graph)) {
      for (const dep of deps) {
        if (!(dep in graph)) {
          continue;
        }
        expect(result.indexOf(dep)).toBeLessThan(result.indexOf(name));
      }
    }
  });

  test('returns the package where a cycle closes', () => {
    const state: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', {
        dependencies: { 'pkg-b': PROD_EDGE },
      }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: { 'pkg-a': PROD_EDGE },
      }),
    };

    expect(sortPackagesByDependencies(['pkg-a', 'pkg-b'], state)).toEqual({
      cycleAt: 'pkg-a',
    });
  });

  test('returns a cycle that does not start at the first package', () => {
    const state: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0'),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: { 'pkg-c': PROD_EDGE },
      }),
      'pkg-c': packageDetails('pkg-c', '1.0.0', {
        dependencies: { 'pkg-b': PROD_EDGE },
      }),
    };

    expect(
      sortPackagesByDependencies(['pkg-a', 'pkg-c', 'pkg-b'], state),
    ).toEqual({
      cycleAt: 'pkg-c',
    });
  });
});
