import { describe, expect, test } from 'vitest';

import { getDirectBumpIntents } from '../get-direct-bump-intents.js';
import { plan } from './plan.js';

describe('getDirectBumpIntents', () => {
  test('records the bump type and message of a normal changeset', () => {
    const intents = getDirectBumpIntents(
      plan([
        {
          bumpType: 'minor',
          changelogCategoryLabel: 'Features',
          packages: ['pkg-a'],
          message: 'Add a thing',
          absoluteFilePath: '/repo/.versionflow/stable/one.md',
        },
      ]),
    );

    expect(intents['pkg-a']).toEqual({
      bumpType: 'minor',
      messagesPerCategory: { Features: ['Add a thing'] },
    });
  });

  test('escalates to the highest bump type across changesets', () => {
    const intents = getDirectBumpIntents(
      plan([
        {
          bumpType: 'patch',
          changelogCategoryLabel: 'Fixes',
          packages: ['pkg-a'],
          message: 'Fix a thing',
          absoluteFilePath: '/repo/.versionflow/stable/one.md',
        },
        {
          bumpType: 'major',
          changelogCategoryLabel: 'Breaking',
          packages: ['pkg-a'],
          message: 'Break a thing',
          absoluteFilePath: '/repo/.versionflow/stable/two.md',
        },
        {
          bumpType: 'minor',
          changelogCategoryLabel: 'Fixes',
          packages: ['pkg-a'],
          message: 'Fix another thing',
          absoluteFilePath: '/repo/.versionflow/stable/three.md',
        },
      ]),
    );

    expect(intents['pkg-a']?.bumpType).toBe('major');
    expect(intents['pkg-a']?.messagesPerCategory).toEqual({
      Fixes: ['Fix a thing', 'Fix another thing'],
      Breaking: ['Break a thing'],
    });
  });

  test('produces no intent for a package whose changesets are all excluded', () => {
    const intents = getDirectBumpIntents(
      plan([
        {
          excludeFromChangelog: true,
          packages: ['pkg-a'],
          message: 'Bump eslint to v10',
          absoluteFilePath: '/repo/.versionflow/stable/one.md',
        },
      ]),
    );

    expect(intents).toEqual({});
  });

  test('ignores excluded changesets when a package also has a normal one', () => {
    const intents = getDirectBumpIntents(
      plan([
        {
          excludeFromChangelog: true,
          packages: ['pkg-a'],
          message: 'Bump eslint to v10',
          absoluteFilePath: '/repo/.versionflow/stable/one.md',
        },
        {
          bumpType: 'patch',
          changelogCategoryLabel: 'Fixes',
          packages: ['pkg-a'],
          message: 'Fix a thing',
          absoluteFilePath: '/repo/.versionflow/stable/two.md',
        },
      ]),
    );

    expect(intents['pkg-a']?.bumpType).toBe('patch');
    expect(intents['pkg-a']?.messagesPerCategory).toEqual({
      Fixes: ['Fix a thing'],
    });
  });

  test('throws when a non-excluded changeset is missing its bump type', () => {
    expect(() =>
      getDirectBumpIntents(
        plan([
          {
            changelogCategoryLabel: 'Fixes',
            packages: ['pkg-a'],
            message: 'Fix a thing',
            absoluteFilePath: '/repo/.versionflow/stable/one.md',
          },
        ]),
      ),
    ).toThrow(/one\.md/);
  });

  test('collects the changesets of a package and a category named like Object properties', () => {
    const intents = getDirectBumpIntents(
      plan([
        {
          bumpType: 'patch',
          changelogCategoryLabel: 'constructor',
          packages: ['constructor', '__proto__'],
          message: 'Fix a thing',
          absoluteFilePath: '/repo/.versionflow/stable/one.md',
        },
        {
          bumpType: 'minor',
          changelogCategoryLabel: 'toString',
          packages: ['constructor'],
          message: 'Add a thing',
          absoluteFilePath: '/repo/.versionflow/stable/two.md',
        },
        {
          bumpType: 'patch',
          changelogCategoryLabel: 'toString',
          packages: ['constructor'],
          message: 'Fix another thing',
          absoluteFilePath: '/repo/.versionflow/stable/three.md',
        },
      ]),
    );

    expect(Object.keys(intents)).toEqual(['constructor', '__proto__']);
    expect(intents['constructor']).toEqual({
      bumpType: 'minor',
      messagesPerCategory: {
        constructor: ['Fix a thing'],
        toString: ['Add a thing', 'Fix another thing'],
      },
    });
    expect(intents['__proto__']?.bumpType).toBe('patch');
    expect(intents['toString']).toBeUndefined();
  });
});
