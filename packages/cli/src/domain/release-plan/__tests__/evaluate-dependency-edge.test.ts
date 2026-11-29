import { describe, expect, test } from 'vitest';

import { evaluateDependencyEdge } from '../evaluate-dependency-edge.js';

describe('evaluateDependencyEdge', () => {
  test('a new version inside the range changes nothing', () => {
    const result = evaluateDependencyEdge(
      { type: 'prod', versionSpecifier: '^1.0.0' },
      '1.1.0',
    );

    expect(result).toEqual({
      isEvaluated: true,
      rangeIsBroken: false,
      isWildcardWorkspace: false,
      forcesDependentRelease: false,
    });
  });

  test('a new version outside the range breaks it and rewrites the specifier', () => {
    const result = evaluateDependencyEdge(
      { type: 'prod', versionSpecifier: '^1.0.0' },
      '2.0.0',
    );

    expect(result.rangeIsBroken).toBe(true);
    expect(result.newVersionSpecifier).toBe('^2.0.0');
    expect(result.forcesDependentRelease).toBe(true);
  });

  test('preserves the range type when rewriting', () => {
    expect(
      evaluateDependencyEdge(
        { type: 'prod', versionSpecifier: '~1.0.0' },
        '2.0.0',
      ).newVersionSpecifier,
    ).toBe('~2.0.0');

    expect(
      evaluateDependencyEdge(
        { type: 'prod', versionSpecifier: '1.0.0' },
        '2.0.0',
      ).newVersionSpecifier,
    ).toBe('2.0.0');
  });

  test('keeps the workspace: protocol when rewriting a pinned workspace specifier', () => {
    const result = evaluateDependencyEdge(
      { type: 'prod', versionSpecifier: 'workspace:^1.0.0' },
      '2.0.0',
    );

    expect(result.isWildcardWorkspace).toBe(false);
    expect(result.rangeIsBroken).toBe(true);
    expect(result.newVersionSpecifier).toBe('workspace:^2.0.0');
  });

  test('a dev dependency never forces a release, but still gets a specifier rewrite', () => {
    const result = evaluateDependencyEdge(
      { type: 'dev', versionSpecifier: '^1.0.0' },
      '2.0.0',
    );

    expect(result.rangeIsBroken).toBe(true);
    expect(result.newVersionSpecifier).toBe('^2.0.0');
    expect(result.forcesDependentRelease).toBe(false);
  });

  test('a wildcard workspace dev dependency does not force a release', () => {
    expect(
      evaluateDependencyEdge(
        { type: 'dev', versionSpecifier: 'workspace:*' },
        '2.0.0',
      ).forcesDependentRelease,
    ).toBe(false);
  });

  test('peer and optional dependencies force a release like prod ones', () => {
    for (const type of ['peer', 'optional'] as const) {
      expect(
        evaluateDependencyEdge({ type, versionSpecifier: '^1.0.0' }, '2.0.0')
          .forcesDependentRelease,
      ).toBe(true);
    }
  });

  // Range-type and bump-size combinations that leave the range satisfied.

  test('^1.0.0 stays satisfied by a patch bump to 1.0.5', () => {
    const result = evaluateDependencyEdge(
      { type: 'prod', versionSpecifier: '^1.0.0' },
      '1.0.5',
    );

    expect(result.rangeIsBroken).toBe(false);
    expect(result.forcesDependentRelease).toBe(false);
  });

  test('~1.2.3 stays satisfied by a patch bump to 1.2.5', () => {
    const result = evaluateDependencyEdge(
      { type: 'prod', versionSpecifier: '~1.2.3' },
      '1.2.5',
    );

    expect(result.rangeIsBroken).toBe(false);
    expect(result.forcesDependentRelease).toBe(false);
  });

  test('>=1.0.0 stays satisfied by 1.5.0', () => {
    const result = evaluateDependencyEdge(
      { type: 'prod', versionSpecifier: '>=1.0.0' },
      '1.5.0',
    );

    expect(result.rangeIsBroken).toBe(false);
    expect(result.forcesDependentRelease).toBe(false);
  });

  test('>1.0.0 stays satisfied by 1.0.1', () => {
    const result = evaluateDependencyEdge(
      { type: 'prod', versionSpecifier: '>1.0.0' },
      '1.0.1',
    );

    expect(result.rangeIsBroken).toBe(false);
    expect(result.forcesDependentRelease).toBe(false);
  });

  test('an exact pin stays satisfied by the same version', () => {
    const result = evaluateDependencyEdge(
      { type: 'prod', versionSpecifier: '1.0.0' },
      '1.0.0',
    );

    expect(result.rangeIsBroken).toBe(false);
    expect(result.forcesDependentRelease).toBe(false);
  });

  // A small bump breaks a tight range, not only a major one.

  test('~1.2.0 is broken by a minor bump to 1.3.0 — new specifier is ~1.3.0', () => {
    const result = evaluateDependencyEdge(
      { type: 'prod', versionSpecifier: '~1.2.0' },
      '1.3.0',
    );

    expect(result.rangeIsBroken).toBe(true);
    expect(result.newVersionSpecifier).toBe('~1.3.0');
  });

  test('an exact pin at 1.0.0 is broken by a patch bump to 1.0.1 — new specifier has no prefix', () => {
    const result = evaluateDependencyEdge(
      { type: 'prod', versionSpecifier: '1.0.0' },
      '1.0.1',
    );

    expect(result.rangeIsBroken).toBe(true);
    expect(result.newVersionSpecifier).toBe('1.0.1');
  });

  test('<=1.5.0 is broken by 2.0.0 — new specifier is <=2.0.0', () => {
    const result = evaluateDependencyEdge(
      { type: 'prod', versionSpecifier: '<=1.5.0' },
      '2.0.0',
    );

    expect(result.rangeIsBroken).toBe(true);
    expect(result.newVersionSpecifier).toBe('<=2.0.0');
  });

  test('a compound range >=1.0.0 <2.0.0 is broken by 2.0.0', () => {
    const result = evaluateDependencyEdge(
      { type: 'prod', versionSpecifier: '>=1.0.0 <2.0.0' },
      '2.0.0',
    );

    expect(result.rangeIsBroken).toBe(true);
    expect(result.forcesDependentRelease).toBe(true);
  });

  // The workspace: protocol.

  test('workspace:* still forces a release on a patch bump, not just a major one', () => {
    const result = evaluateDependencyEdge(
      { type: 'prod', versionSpecifier: 'workspace:*' },
      '1.0.1',
    );

    expect(result.isWildcardWorkspace).toBe(true);
    expect(result.rangeIsBroken).toBe(false);
    expect(result.forcesDependentRelease).toBe(true);
  });

  test('workspace:^1.0.0 stays satisfied by a patch bump to 1.0.1', () => {
    const result = evaluateDependencyEdge(
      { type: 'prod', versionSpecifier: 'workspace:^1.0.0' },
      '1.0.1',
    );

    expect(result.isWildcardWorkspace).toBe(false);
    expect(result.rangeIsBroken).toBe(false);
    expect(result.forcesDependentRelease).toBe(false);
  });

  test('workspace:~1.2.0 is broken by a minor bump to 1.3.0 — new specifier is workspace:~1.3.0', () => {
    const result = evaluateDependencyEdge(
      { type: 'prod', versionSpecifier: 'workspace:~1.2.0' },
      '1.3.0',
    );

    expect(result.rangeIsBroken).toBe(true);
    expect(result.newVersionSpecifier).toBe('workspace:~1.3.0');
  });

  test('workspace:1.0.0 exact pin is broken by a patch bump to 1.0.1 — new specifier is workspace:1.0.1', () => {
    const result = evaluateDependencyEdge(
      { type: 'prod', versionSpecifier: 'workspace:1.0.0' },
      '1.0.1',
    );

    expect(result.rangeIsBroken).toBe(true);
    expect(result.newVersionSpecifier).toBe('workspace:1.0.1');
  });

  // semver rejects a prerelease version against a range that carries no
  // prerelease of its own, even when the core version would satisfy it.

  test('a prerelease core version outside the range still breaks it (2.0.0-next.0 vs ^1.0.0)', () => {
    const result = evaluateDependencyEdge(
      { type: 'prod', versionSpecifier: '^1.0.0' },
      '2.0.0-next.0',
    );

    expect(result.rangeIsBroken).toBe(true);
    expect(result.forcesDependentRelease).toBe(true);
  });

  test('a prerelease core version inside the range still breaks it — semver rejects prereleases by default (1.1.0-next.0 vs ^1.0.0)', () => {
    const result = evaluateDependencyEdge(
      { type: 'prod', versionSpecifier: '^1.0.0' },
      '1.1.0-next.0',
    );

    expect(result.rangeIsBroken).toBe(true);
    expect(result.forcesDependentRelease).toBe(true);
  });

  // ---------------------------------------------------------------------
  // Specifiers that are not semver ranges are not something a version can
  // be checked against: they never break, never force a release and are
  // never rewritten.
  // ---------------------------------------------------------------------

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
  ])('%s is left alone', (versionSpecifier) => {
    for (const type of ['prod', 'dev', 'peer', 'optional'] as const) {
      expect(
        evaluateDependencyEdge({ type, versionSpecifier }, '2.0.0'),
      ).toEqual({
        isEvaluated: false,
        rangeIsBroken: false,
        isWildcardWorkspace: false,
        forcesDependentRelease: false,
      });
    }
  });

  test.each(['*', ''])(
    'a plain %j specifier stays satisfied',
    (versionSpecifier) => {
      expect(
        evaluateDependencyEdge({ type: 'prod', versionSpecifier }, '2.0.0'),
      ).toEqual({
        isEvaluated: true,
        rangeIsBroken: false,
        isWildcardWorkspace: false,
        forcesDependentRelease: false,
      });
    },
  );

  test.each(['workspace:*', 'workspace:^', 'workspace:~'])(
    '%s is evaluated as a wildcard workspace specifier',
    (versionSpecifier) => {
      expect(
        evaluateDependencyEdge({ type: 'prod', versionSpecifier }, '2.0.0'),
      ).toEqual({
        isEvaluated: true,
        rangeIsBroken: false,
        isWildcardWorkspace: true,
        forcesDependentRelease: true,
      });
    },
  );
});
