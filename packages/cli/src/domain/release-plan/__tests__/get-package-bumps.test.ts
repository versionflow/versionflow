import { describe, expect, test } from 'vitest';

import type { SameVersionBatch } from '../same-version-batch.js';
import { getPackageBumps } from '../get-package-bumps.js';
import { intent } from './intent.js';
import { plan } from './plan.js';
import { changeset } from '../../../test-support/changeset.js';

function batchOf(packages: string[]): SameVersionBatch[] {
  return [{ flowName: 'stable', batchIndex: 0, packages }];
}

describe('getPackageBumps', () => {
  test('a package named in a changeset has the changeset reason', () => {
    const result = getPackageBumps(
      plan([changeset('/changesets/a-minor.md', ['a'], { bumpType: 'minor' })]),
      { a: intent('minor') },
      {},
      [],
    );

    expect(result).toEqual({
      a: { bumpType: 'minor', reasons: ['changeset'] },
    });
  });

  test('a package released only because of a dependency has the dependency reason', () => {
    const result = getPackageBumps(
      plan([]),
      { b: intent('patch') },
      { b: ['a@2.0.0'] },
      [],
    );

    expect(result).toEqual({
      b: { bumpType: 'patch', reasons: ['dependency'] },
    });
  });

  test('a package named in a changeset whose dependency also left its range has both reasons', () => {
    const result = getPackageBumps(
      plan([changeset('/changesets/b-patch.md', ['b'], { bumpType: 'patch' })]),
      { b: intent('patch') },
      { b: ['a@2.0.0'] },
      [],
    );

    expect(result).toEqual({
      b: { bumpType: 'patch', reasons: ['changeset', 'dependency'] },
    });
  });

  test('a batch member added by its batch has only the sameVersion reason', () => {
    const result = getPackageBumps(
      plan([changeset('/changesets/a-minor.md', ['a'], { bumpType: 'minor' })]),
      { a: intent('minor'), c: intent('minor') },
      {},
      batchOf(['a', 'c']),
    );

    expect(result).toEqual({
      a: { bumpType: 'minor', reasons: ['changeset'] },
      c: { bumpType: 'minor', reasons: ['sameVersion'] },
    });
  });

  test('a batch member raised by its batch has the sameVersion reason too', () => {
    const result = getPackageBumps(
      plan([
        changeset('/changesets/a-minor.md', ['a'], { bumpType: 'minor' }),
        changeset('/changesets/c-patch.md', ['c'], { bumpType: 'patch' }),
      ]),
      { a: intent('minor'), c: intent('minor') },
      {},
      batchOf(['a', 'c']),
    );

    expect(result).toEqual({
      a: { bumpType: 'minor', reasons: ['changeset'] },
      c: { bumpType: 'minor', reasons: ['changeset', 'sameVersion'] },
    });
  });

  test('a batch member whose bump type already matched gets no sameVersion reason', () => {
    const result = getPackageBumps(
      plan([
        changeset('/changesets/a-minor.md', ['a'], { bumpType: 'minor' }),
        changeset('/changesets/c-minor.md', ['c'], { bumpType: 'minor' }),
      ]),
      { a: intent('minor'), c: intent('minor') },
      {},
      batchOf(['a', 'c']),
    );

    expect(result).toEqual({
      a: { bumpType: 'minor', reasons: ['changeset'] },
      c: { bumpType: 'minor', reasons: ['changeset'] },
    });
  });

  test('a dependent batch member raised above patch has dependency and sameVersion', () => {
    const result = getPackageBumps(
      plan([changeset('/changesets/a-minor.md', ['a'], { bumpType: 'minor' })]),
      { a: intent('minor'), c: intent('minor') },
      { c: ['x@2.0.0'] },
      batchOf(['a', 'c']),
    );

    expect(result['c']).toEqual({
      bumpType: 'minor',
      reasons: ['dependency', 'sameVersion'],
    });
  });

  test('all three reasons, in the fixed order', () => {
    const result = getPackageBumps(
      plan([
        changeset('/changesets/a-minor.md', ['a'], { bumpType: 'minor' }),
        changeset('/changesets/c-patch.md', ['c'], { bumpType: 'patch' }),
      ]),
      { a: intent('minor'), c: intent('minor') },
      { c: ['x@2.0.0'] },
      batchOf(['a', 'c']),
    );

    expect(result['c']).toEqual({
      bumpType: 'minor',
      reasons: ['changeset', 'dependency', 'sameVersion'],
    });
  });

  test('a changeset excluded from the changelog is not a changeset reason', () => {
    const result = getPackageBumps(
      plan([
        {
          excludeFromChangelog: true,
          packages: ['b'],
          message: 'internal',
          absoluteFilePath: '/changesets/excluded.md',
        },
      ]),
      { b: intent('patch') },
      { b: ['a@2.0.0'] },
      [],
    );

    expect(result).toEqual({
      b: { bumpType: 'patch', reasons: ['dependency'] },
    });
  });

  test('has no bump for a name that is only an Object property', () => {
    const result = getPackageBumps(
      plan([changeset('/changesets/a-minor.md', ['a'], { bumpType: 'minor' })]),
      { a: intent('minor') },
      {},
      [],
    );

    expect(result['constructor']).toBeUndefined();
    expect(result['toString']).toBeUndefined();
  });
});
