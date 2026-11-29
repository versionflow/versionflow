import { EXTENSIVE_CONFIG } from '../../../test-support/extensive-config.js';
import { MINIMUM_VALID_CONFIG } from '../../../test-support/minimum-valid-config.js';
import { describe, expect, test } from 'vitest';

import { Ajv } from 'ajv';
import { buildConfigJsonSchema } from '../build-config-json-schema.js';
import { readFileSync } from 'node:fs';

const REPO_CONFIG_PATH = new URL(
  '../../../../../../.versionflow/config.json',
  import.meta.url,
);

// `strict` rejects unknown keywords, so a typo in a `.meta()` key fails here.
// `strictRequired` is off because the preset's `then`/`else` branches name
// properties declared one level up, which is valid JSON Schema. Formats
// (`uri`) are not checked; editors handle them on their own.
const validate = new Ajv({
  strict: true,
  strictRequired: false,
  validateFormats: false,
}).compile(buildConfigJsonSchema());

const REPO_CONFIG: unknown = JSON.parse(
  readFileSync(REPO_CONFIG_PATH, 'utf-8'),
);

describe('buildConfigJsonSchema', () => {
  test('targets draft-07', () => {
    expect(buildConfigJsonSchema()).toMatchObject({
      $schema: 'http://json-schema.org/draft-07/schema#',
    });
  });

  test('allows "$schema"', () => {
    expect(buildConfigJsonSchema()).toMatchObject({
      properties: { $schema: { type: 'string' } },
    });
    expect(
      validate({
        $schema: 'https://unpkg.com/@versionflow/config@0.1.0/schema.json',
        ...MINIMUM_VALID_CONFIG,
      }),
    ).toBe(true);
  });

  test.each([
    ['the repo’s own config', REPO_CONFIG],
    ['the minimum valid config', MINIMUM_VALID_CONFIG],
    ['the extensive config', EXTENSIVE_CONFIG],
  ])('accepts %s', (_, config) => {
    expect(validate(config)).toBe(true);
  });

  const stableFlow = { type: 'stable', releaseBranch: 'main', include: ['a'] };

  test.each([
    ['an unknown top-level key', { releaseFlows: { a: stableFlow }, x: 1 }],
    ['no release flows', { releaseFlows: {} }],
    [
      'a flow name that is not a plain directory name',
      { releaseFlows: { '../a': stableFlow } },
    ],
    [
      'a snapshot tag of "latest"',
      { releaseFlows: { a: stableFlow }, snapshot: { tag: 'latest' } },
    ],
    [
      'an unknown flow type',
      { releaseFlows: { a: { ...stableFlow, type: 'beta' } } },
    ],
    [
      'a stable flow with the keys of a prerelease flow',
      {
        releaseFlows: {
          a: {
            ...stableFlow,
            stableReleaseBranch: 'main',
            prereleaseStages: { next: { tag: 'next', releaseBranch: 'next' } },
          },
        },
      },
    ],
    [
      'a prerelease flow with the keys of a stable flow',
      {
        releaseFlows: {
          a: {
            type: 'prerelease',
            releaseBranch: 'main',
            include: ['a'],
          },
        },
      },
    ],
    [
      'a prerelease stage named "stable"',
      {
        releaseFlows: {
          a: {
            type: 'prerelease',
            stableReleaseBranch: 'main',
            prereleaseStages: { stable: { tag: 'x', releaseBranch: 'x' } },
            include: ['a'],
          },
        },
      },
    ],
    [
      'an excluded preset with a bump type',
      {
        releaseFlows: { a: stableFlow },
        changePresets: {
          docs: {
            description: 'Docs',
            excludeFromChangelog: true,
            bumpType: 'patch',
          },
        },
      },
    ],
    [
      'a preset without a category label',
      {
        releaseFlows: { a: stableFlow },
        changePresets: { fix: { description: 'Fix', bumpType: 'patch' } },
      },
    ],
    [
      'a release flow named "__proto__"',
      JSON.parse(
        '{ "releaseFlows": { "__proto__": { "type": "stable", "releaseBranch": "main", "include": ["a"] } } }',
      ),
    ],
    [
      'a prerelease stage named "__proto__"',
      JSON.parse(
        '{ "releaseFlows": { "a": { "type": "prerelease", "stableReleaseBranch": "main", "prereleaseStages": { "__proto__": { "tag": "x", "releaseBranch": "x" } }, "include": ["a"] } } }',
      ),
    ],
    [
      'a change preset named "__proto__"',
      JSON.parse(
        '{ "releaseFlows": { "a": { "type": "stable", "releaseBranch": "main", "include": ["a"] } }, "changePresets": { "__proto__": { "description": "Fix", "bumpType": "patch", "changelogCategoryLabel": "Fixes" } } }',
      ),
    ],
  ])('rejects %s', (_, config) => {
    expect(validate(config)).toBe(false);
  });
});
