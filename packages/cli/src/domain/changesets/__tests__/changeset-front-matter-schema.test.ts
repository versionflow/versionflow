import { describe, expect, expectTypeOf, test } from 'vitest';

import type { ChangesetFrontMatter } from '../../../shared/types/changeset.js';
import type z from 'zod';
import { changesetFrontMatterSchema } from '../changeset-front-matter-schema.js';

function parseIssues(input: unknown): { message: string; path: string }[] {
  const result = changesetFrontMatterSchema.safeParse(input);

  if (result.success) {
    return [];
  }

  return result.error.issues.map((issue) => ({
    message: issue.message,
    path: issue.path.join('.'),
  }));
}

describe('changesetFrontMatterSchema', () => {
  // Compiled by `pnpm check-types`: `satisfies` on the schema
  // checks one direction only, this checks that the two types are identical.
  test('its output type is exactly ChangesetFrontMatter', () => {
    expectTypeOf<
      z.infer<typeof changesetFrontMatterSchema>
    >().toEqualTypeOf<ChangesetFrontMatter>();
  });

  test('accepts a normal changeset', () => {
    expect(
      parseIssues({
        bumpType: 'patch',
        packages: ['pkg-a'],
        changelogCategoryLabel: 'Fixes',
      }),
    ).toEqual([]);
  });

  test('accepts an excluded changeset with no bump type and no label', () => {
    expect(
      parseIssues({ excludeFromChangelog: true, packages: ['pkg-a'] }),
    ).toEqual([]);
  });

  test('accepts excludeFromChangelog set to false as a normal changeset', () => {
    expect(
      parseIssues({
        excludeFromChangelog: false,
        bumpType: 'patch',
        packages: ['pkg-a'],
        changelogCategoryLabel: 'Fixes',
      }),
    ).toEqual([]);
  });

  test('rejects a bump type on an excluded changeset', () => {
    expect(
      parseIssues({
        excludeFromChangelog: true,
        bumpType: 'patch',
        packages: ['pkg-a'],
      }),
    ).toEqual([
      {
        message: 'Must not be set if "excludeFromChangelog" is "true"',
        path: 'bumpType',
      },
    ]);
  });

  test('rejects a changelog category label on an excluded changeset', () => {
    expect(
      parseIssues({
        excludeFromChangelog: true,
        packages: ['pkg-a'],
        changelogCategoryLabel: 'Fixes',
      }),
    ).toEqual([
      {
        message: 'Must not be set if "excludeFromChangelog" is "true"',
        path: 'changelogCategoryLabel',
      },
    ]);
  });

  test('requires a bump type when the changeset is not excluded', () => {
    expect(
      parseIssues({ packages: ['pkg-a'], changelogCategoryLabel: 'Fixes' }),
    ).toEqual([
      {
        message: 'Property is required if "excludeFromChangelog" is not "true"',
        path: 'bumpType',
      },
    ]);
  });

  test('requires a changelog category label when the changeset is not excluded', () => {
    expect(parseIssues({ bumpType: 'patch', packages: ['pkg-a'] })).toEqual([
      {
        message: 'Property is required if "excludeFromChangelog" is not "true"',
        path: 'changelogCategoryLabel',
      },
    ]);
  });

  test('still rejects an invalid bump type value', () => {
    expect(
      parseIssues({
        bumpType: 'huge',
        packages: ['pkg-a'],
        changelogCategoryLabel: 'Fixes',
      }),
    ).toEqual([
      {
        message: 'Must be one of the following: "patch", "minor", "major"',
        path: 'bumpType',
      },
    ]);
  });

  test('rejects an empty changelog category label', () => {
    expect(
      parseIssues({
        bumpType: 'patch',
        packages: ['pkg-a'],
        changelogCategoryLabel: '',
      }),
    ).toEqual([
      {
        message: 'Must not be an empty string',
        path: 'changelogCategoryLabel',
      },
    ]);
  });

  test('still rejects an empty packages array', () => {
    expect(
      parseIssues({
        bumpType: 'patch',
        packages: [],
        changelogCategoryLabel: 'Fixes',
      }),
    ).toEqual([
      {
        message: 'Must be a non-empty array of package names',
        path: 'packages',
      },
    ]);
  });
});
