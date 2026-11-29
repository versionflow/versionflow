import { EXTENSIVE_CONFIG } from '../../../test-support/extensive-config.js';
import { MINIMUM_VALID_CONFIG } from '../../../test-support/minimum-valid-config.js';
import { describe, expect, test } from 'vitest';

import { validateConfig } from '../validate-config.js';

describe('validateConfig', () => {
  describe('top level', () => {
    test('should return errors for invalid config types', () => {
      expect(validateConfig(null)).toEqual([
        {
          message: 'Must be an object, not null',
        },
      ]);
      expect(validateConfig('')).toEqual([
        {
          message: 'Must be an object, not a string',
        },
      ]);
      expect(validateConfig(undefined)).toEqual([
        {
          message: 'Must be an object, not undefined',
        },
      ]);
      expect(validateConfig([])).toEqual([
        {
          message: 'Must be an object, not an array',
        },
      ]);
      expect(validateConfig(1)).toEqual([
        {
          message: 'Must be an object, not a number',
        },
      ]);
    });

    test('should return an error if required top-level props are not provided', () => {
      expect(validateConfig({})).toEqual([
        {
          message: 'Property is required',
          location: { kind: 'json', value: 'releaseFlows' },
        },
      ]);
    });

    test('should accept a string "$schema"', () => {
      expect(
        validateConfig({
          $schema: 'https://unpkg.com/@versionflow/config@0.1.0/schema.json',
          ...MINIMUM_VALID_CONFIG,
        }),
      ).toEqual([]);
    });

    test('should return an error if "$schema" is not a string', () => {
      expect(validateConfig({ $schema: 1, ...MINIMUM_VALID_CONFIG })).toEqual([
        {
          message: '"$schema" must be a string, not a number',
          location: { kind: 'json', value: '$schema' },
        },
      ]);
    });

    test('should name the key and both types when a value has the wrong type', () => {
      expect(
        validateConfig({
          changePresets: [],
          releaseFlows: {
            main: { type: 'stable', releaseBranch: 1, include: 'pkg-a' },
          },
        }),
      ).toEqual([
        {
          message: '"changePresets" must be an object, not an array',
          location: { kind: 'json', value: 'changePresets' },
        },
        {
          message: '"releaseBranch" must be a string, not a number',
          location: { kind: 'json', value: 'releaseFlows.main.releaseBranch' },
        },
        {
          message: '"include" must be an array, not a string',
          location: { kind: 'json', value: 'releaseFlows.main.include' },
        },
      ]);
    });

    test('should name the array index when an item has the wrong type', () => {
      expect(
        validateConfig({
          releaseFlows: {
            main: {
              type: 'stable',
              releaseBranch: 'main',
              include: ['pkg-a', 1],
            },
          },
        }),
      ).toEqual([
        {
          message: '"include[1]" must be a string, not a number',
          location: { kind: 'json', value: 'releaseFlows.main.include.1' },
        },
      ]);
    });

    test('should name every unknown key', () => {
      expect(
        validateConfig({ ...MINIMUM_VALID_CONFIG, flows: {}, preset: 1 }),
      ).toEqual([{ message: 'Unknown keys "flows", "preset"' }]);
    });
  });

  describe('releaseFlows', () => {
    test('should return an error if releaseFlows is empty', () => {
      expect(validateConfig({ releaseFlows: {} })).toEqual([
        {
          message: 'At least one release flow must be defined',
          location: { kind: 'json', value: 'releaseFlows' },
        },
      ]);
    });

    describe('flow name', () => {
      const flow = { type: 'stable', releaseBranch: 'main', include: ['a'] };

      test.each(['main', 'v1.x', 'next_2', 'Core-UI', '1'])(
        'should accept a flow named %j',
        (name) => {
          expect(validateConfig({ releaseFlows: { [name]: flow } })).toEqual(
            [],
          );
        },
      );

      // The flow name is a directory name under `.versionflow/`.
      test.each(['../../tmp/x', '..', '.hidden', '-x', '_x', 'a/b', 'a b', ''])(
        'should return an error if a flow is named %j',
        (name) => {
          expect(validateConfig({ releaseFlows: { [name]: flow } })).toEqual([
            {
              message:
                'Flow name must contain only letters, digits, "-", "_" and ".", and must start with a letter or digit',
              location: { kind: 'json', value: `releaseFlows.${name}` },
            },
          ]);
        },
      );
    });

    test('should return errors for required properties of a prerelease flow', () => {
      expect(
        validateConfig({ releaseFlows: { next: { type: 'prerelease' } } }),
      ).toEqual([
        {
          location: {
            kind: 'json',
            value: 'releaseFlows.next.stableReleaseBranch',
          },
          message: 'Property is required',
        },
        {
          message: 'Property is required',
          location: {
            kind: 'json',
            value: 'releaseFlows.next.prereleaseStages',
          },
        },
        {
          message: 'Property is required',
          location: { kind: 'json', value: 'releaseFlows.next.include' },
        },
      ]);
    });

    test('should return errors for required properties of a stable release flow', () => {
      expect(
        validateConfig({ releaseFlows: { next: { type: 'stable' } } }),
      ).toEqual([
        {
          location: { kind: 'json', value: 'releaseFlows.next.releaseBranch' },
          message: 'Property is required',
        },
        {
          message: 'Property is required',
          location: { kind: 'json', value: 'releaseFlows.next.include' },
        },
      ]);
    });

    describe('distTag', () => {
      const stableFlowWithDistTag = (distTag: unknown) => ({
        releaseFlows: {
          main: {
            type: 'stable',
            releaseBranch: 'v1.x',
            distTag,
            include: ['pkg-a'],
          },
        },
      });

      test.each([
        'latest',
        'v1-lts',
        'latest-1',
        'legacy',
        'release-1.x',
        // Not a SemVer prerelease identifier, which only stage tags must be.
        'v1_lts',
      ])('should accept the dist-tag %j', (distTag) => {
        expect(validateConfig(stableFlowWithDistTag(distTag))).toEqual([]);
      });

      test('should return an error if distTag is an empty string', () => {
        expect(validateConfig(stableFlowWithDistTag(''))).toEqual([
          {
            message: 'Must not be an empty string',
            location: { kind: 'json', value: 'releaseFlows.main.distTag' },
          },
        ]);
      });

      test.each(['v1', '1.x', 'v1.2.3', '1', '^1.0.0', 'x', '*'])(
        'should return an error if distTag is the SemVer range %j',
        (distTag) => {
          expect(validateConfig(stableFlowWithDistTag(distTag))).toEqual([
            {
              message:
                'Must not be a valid SemVer range — npm refuses tags like "v1" or "1.x". Use a name such as "v1-lts" or "latest-1"',
              location: { kind: 'json', value: 'releaseFlows.main.distTag' },
            },
          ]);
        },
      );

      test.each(['my tag', 'v1/lts', 'tag?', 'lts@1'])(
        'should return an error if distTag %j is not URL-safe',
        (distTag) => {
          expect(validateConfig(stableFlowWithDistTag(distTag))).toEqual([
            {
              message:
                'Must be a valid npm dist-tag: letters, digits and URL-safe characters such as "-", "_" and "." only',
              location: { kind: 'json', value: 'releaseFlows.main.distTag' },
            },
          ]);
        },
      );

      test('should reject distTag on a prerelease flow', () => {
        expect(
          validateConfig({
            releaseFlows: {
              main: {
                type: 'prerelease',
                stableReleaseBranch: 'main',
                distTag: 'v1-lts',
                prereleaseStages: { next: { tag: 'next', releaseBranch: 'n' } },
                include: ['pkg-a'],
              },
            },
          }),
        ).toEqual([
          {
            message: 'Unknown key "distTag"',
            location: { kind: 'json', value: 'releaseFlows.main' },
          },
        ]);
      });
    });

    test('should return an error if type is invalid', () => {
      expect(
        validateConfig({
          releaseFlows: {
            next: { type: 'multi-release', releaseBranch: 'main' },
          },
        }),
      ).toEqual([
        {
          location: { kind: 'json', value: 'releaseFlows.next.type' },
          message:
            'Invalid release flow type. Expected one of: "prerelease", "stable"',
        },
      ]);
    });

    test('should require at least one item in include', () => {
      expect(
        validateConfig({
          releaseFlows: {
            next: {
              type: 'prerelease',
              stableReleaseBranch: 'main',
              prereleaseStages: {
                next: {
                  tag: 'next',
                  releaseBranch: 'next',
                },
              },

              include: [],
            },
            stable: { type: 'stable', releaseBranch: 'main', include: [] },
          },
        }),
      ).toEqual([
        {
          location: { kind: 'json', value: 'releaseFlows.next.include' },
          message: 'At least one package must be specified for a release flow',
        },
        {
          location: { kind: 'json', value: 'releaseFlows.stable.include' },
          message: 'At least one package must be specified for a release flow',
        },
      ]);
    });

    test('should return an error if a prerelease stage is named "stable"', () => {
      expect(
        validateConfig({
          releaseFlows: {
            next: {
              type: 'prerelease',
              stableReleaseBranch: 'main',
              prereleaseStages: {
                stable: {
                  tag: 'next',
                  releaseBranch: 'next',
                },
              },

              include: ['some-package'],
            },
          },
        }),
      ).toEqual([
        {
          location: {
            kind: 'json',
            value: 'releaseFlows.next.prereleaseStages',
          },
          message:
            '"stable" is a reserved name and cannot be used for prerelease stage name',
        },
      ]);
    });

    test('should return an error if a prerelease stage does not have a property "tag"', () => {
      expect(
        validateConfig({
          releaseFlows: {
            next: {
              type: 'prerelease',
              stableReleaseBranch: 'main',
              prereleaseStages: {
                next: {
                  releaseBranch: 'next',
                },
              },

              include: ['some-package'],
            },
          },
        }),
      ).toEqual([
        {
          location: {
            kind: 'json',
            value: 'releaseFlows.next.prereleaseStages.next.tag',
          },
          message: 'Property is required',
        },
      ]);
    });

    describe('prerelease stage tag', () => {
      const flowWithStageTag = (tag: unknown) => ({
        releaseFlows: {
          main: {
            type: 'prerelease',
            stableReleaseBranch: 'main',
            prereleaseStages: { next: { tag, releaseBranch: 'release/next' } },
            include: ['pkg-a'],
          },
        },
      });
      const location = {
        kind: 'json',
        value: 'releaseFlows.main.prereleaseStages.next.tag',
      };

      test.each(['next', 'alpha', 'rc', 'canary-1', 'rc.1', 'beta-2'])(
        'should accept the tag %j',
        (tag) => {
          expect(validateConfig(flowWithStageTag(tag))).toEqual([]);
        },
      );

      test('should return an error if the tag is an empty string', () => {
        expect(validateConfig(flowWithStageTag(''))).toEqual([
          { message: 'Must not be an empty string', location },
        ]);
      });

      test.each(['v1', '1.x', '*'])(
        'should return an error if the tag is the SemVer range %j',
        (tag) => {
          expect(validateConfig(flowWithStageTag(tag))).toEqual([
            {
              message:
                'Must not be a valid SemVer range — npm refuses tags like "v1" or "1.x". Use a name such as "v1-lts" or "latest-1"',
              location,
            },
          ]);
        },
      );

      test.each(['my tag', 'next/1'])(
        'should return an error if the tag %j is not URL-safe',
        (tag) => {
          expect(validateConfig(flowWithStageTag(tag))).toEqual([
            {
              message:
                'Must be a valid npm dist-tag: letters, digits and URL-safe characters such as "-", "_" and "." only',
              location,
            },
          ]);
        },
      );

      test.each(['next_1', 'next~', 'beta.01', 'next.', 'next..1'])(
        'should return an error if the tag %j is not a SemVer prerelease identifier',
        (tag) => {
          expect(validateConfig(flowWithStageTag(tag))).toEqual([
            {
              message:
                'Must be a valid SemVer prerelease identifier: letters, digits, "-" and "." only, and no number with a leading zero',
              location,
            },
          ]);
        },
      );
    });

    test('should return an error if an array in sameVersionPackages contains less than two elements', () => {
      expect(
        validateConfig({
          releaseFlows: {
            next: {
              type: 'prerelease',
              stableReleaseBranch: 'main',
              prereleaseStages: {
                next: { tag: 'next', releaseBranch: 'next' },
              },

              sameVersionPackages: [['some-package']],

              include: ['some-package'],
            },
          },
        }),
      ).toEqual([
        {
          location: {
            kind: 'json',
            value: 'releaseFlows.next.sameVersionPackages.0',
          },
          message:
            'The array of packages that share a version should contain at least 2 items',
        },
      ]);
    });

    test('should return an error if the prerelease flow uses the same branch as the stable release branch', () => {
      expect(
        validateConfig({
          releaseFlows: {
            next: {
              type: 'prerelease',
              stableReleaseBranch: 'main',
              prereleaseStages: {
                next: {
                  tag: 'next',
                  releaseBranch: 'main',
                },
              },
              include: ['pkg-a'],
            },
          },
        }),
      ).toEqual([
        {
          location: { kind: 'json', value: 'releaseFlows.next' },
          message:
            'Multiple release stages in the same flow cannot use the same branch',
        },
      ]);
    });
    test('should accept packages named like Object properties', () => {
      expect(
        validateConfig({
          releaseFlows: {
            stable: {
              type: 'stable',
              releaseBranch: 'main',
              include: ['constructor', 'toString', '__proto__'],
              sameVersionPackages: [['constructor', 'toString', '__proto__']],
            },
          },
        }),
      ).toEqual([]);
    });

    test('should report a package named like an Object property shared by two flows or two batches', () => {
      expect(
        validateConfig({
          releaseFlows: {
            stable: {
              type: 'stable',
              releaseBranch: 'main',
              include: ['constructor', 'toString'],
              sameVersionPackages: [
                ['constructor', 'toString'],
                ['toString', 'constructor'],
              ],
            },
            docs: {
              type: 'stable',
              releaseBranch: 'main',
              include: ['constructor'],
            },
          },
        }),
      ).toEqual([
        {
          location: { kind: 'json', value: 'releaseFlows' },
          message:
            'Package "constructor" must not be included in multiple release flows: "stable", "docs"',
        },
        {
          location: {
            kind: 'json',
            value: 'releaseFlows.stable.sameVersionPackages',
          },
          message: 'Package "constructor" must not occur in multiple batches',
        },
        {
          location: {
            kind: 'json',
            value: 'releaseFlows.stable.sameVersionPackages',
          },
          message: 'Package "toString" must not occur in multiple batches',
        },
      ]);
    });
  });

  describe('gitTags', () => {
    test('should accept gitTags on a stable and a prerelease flow', () => {
      expect(
        validateConfig({
          releaseFlows: {
            stable: {
              type: 'stable',
              releaseBranch: 'main',
              include: ['pkg-a'],
              gitTags: false,
            },
            next: {
              type: 'prerelease',
              stableReleaseBranch: 'release/stable',
              prereleaseStages: {
                next: { tag: 'next', releaseBranch: 'next' },
              },
              include: ['pkg-b'],
              gitTags: true,
            },
          },
        }),
      ).toEqual([]);
    });

    test('should return an error if gitTags is not a boolean', () => {
      expect(
        validateConfig({
          releaseFlows: {
            stable: {
              type: 'stable',
              releaseBranch: 'main',
              include: ['pkg-a'],
              gitTags: 'yes',
            },
          },
        }),
      ).toEqual([
        {
          location: { kind: 'json', value: 'releaseFlows.stable.gitTags' },
          message: '"gitTags" must be a boolean, not a string',
        },
      ]);
    });
  });

  describe('changePresets', () => {
    test('should return errors if required properties are missing', () => {
      expect(
        validateConfig({
          ...MINIMUM_VALID_CONFIG,
          changePresets: {
            chore: {},
          },
        }),
      ).toEqual([
        {
          location: { kind: 'json', value: 'changePresets.chore.description' },
          message: 'Property is required',
        },
      ]);
    });

    test('should return an error if bumpType is not a valid value', () => {
      expect(
        validateConfig({
          ...MINIMUM_VALID_CONFIG,
          changePresets: {
            chore: {
              description: 'A chore',
              bumpType: 'huge',
              changelogCategoryLabel: 'Chores',
            },
          },
        }),
      ).toEqual([
        {
          location: { kind: 'json', value: 'changePresets.chore.bumpType' },
          message: 'Must be one of the following: "patch", "minor", "major"',
        },
      ]);
    });

    test('should return an error if bumpType is missing and excludeFromChangelog is not set to "true"', () => {
      expect(
        validateConfig({
          ...MINIMUM_VALID_CONFIG,
          changePresets: {
            feature: {
              description: 'A new feature',
              changelogCategoryLabel: 'Features',
            },
          },
        }),
      ).toEqual([
        {
          message:
            'Property is required if "excludeFromChangelog" is not "true"',
          location: { kind: 'json', value: 'changePresets.feature.bumpType' },
        },
      ]);
    });

    test('should return an error if changelogCategoryLabel is missing and excludeFromChangelog is not set to "true"', () => {
      expect(
        validateConfig({
          ...MINIMUM_VALID_CONFIG,
          changePresets: {
            feature: {
              description: 'A new feature',
              bumpType: 'patch',
            },
          },
        }),
      ).toEqual([
        {
          message:
            'Property is required if "excludeFromChangelog" is not "true"',
          location: {
            kind: 'json',
            value: 'changePresets.feature.changelogCategoryLabel',
          },
        },
      ]);
    });

    test('should return an error if bumpType is set together with excludeFromChangelog', () => {
      expect(
        validateConfig({
          ...MINIMUM_VALID_CONFIG,
          changePresets: {
            docs: {
              description: 'Docs only',
              bumpType: 'patch',
              excludeFromChangelog: true,
            },
          },
        }),
      ).toEqual([
        {
          message: 'Must not be set if "excludeFromChangelog" is "true"',
          location: { kind: 'json', value: 'changePresets.docs.bumpType' },
        },
      ]);
    });

    test('should return an error if changelogCategoryLabel is set together with excludeFromChangelog', () => {
      expect(
        validateConfig({
          ...MINIMUM_VALID_CONFIG,
          changePresets: {
            docs: {
              description: 'Docs only',
              excludeFromChangelog: true,
              changelogCategoryLabel: 'Docs',
            },
          },
        }),
      ).toEqual([
        {
          message: 'Must not be set if "excludeFromChangelog" is "true"',
          location: {
            kind: 'json',
            value: 'changePresets.docs.changelogCategoryLabel',
          },
        },
      ]);
    });

    test('should accept excludeFromChangelog set to false alongside bumpType and a label', () => {
      expect(
        validateConfig({
          ...MINIMUM_VALID_CONFIG,
          changePresets: {
            fix: {
              description: 'A fix',
              bumpType: 'patch',
              excludeFromChangelog: false,
              changelogCategoryLabel: 'Fixes',
            },
          },
        }),
      ).toEqual([]);
    });

    test('should return an error if changelogCategoryLabel is an empty string', () => {
      expect(
        validateConfig({
          ...MINIMUM_VALID_CONFIG,
          changePresets: {
            feature: {
              description: 'A new feature',
              bumpType: 'patch',
              changelogCategoryLabel: '',
            },
          },
        }),
      ).toEqual([
        {
          message: 'Must not be an empty string',
          location: {
            kind: 'json',
            value: 'changePresets.feature.changelogCategoryLabel',
          },
        },
      ]);
    });
  });

  describe('snapshot', () => {
    test('should accept an empty snapshot and a full snapshot', () => {
      expect(validateConfig({ ...MINIMUM_VALID_CONFIG, snapshot: {} })).toEqual(
        [],
      );
      expect(
        validateConfig({
          ...MINIMUM_VALID_CONFIG,
          snapshot: { registry: 'http://localhost:4873', tag: 'pr-12' },
        }),
      ).toEqual([]);
    });

    test('should return an error if registry is not a URL', () => {
      expect(
        validateConfig({
          ...MINIMUM_VALID_CONFIG,
          snapshot: { registry: 'localhost:4873' },
        }),
      ).toEqual([
        {
          message: 'Invalid URL',
          location: { kind: 'json', value: 'snapshot.registry' },
        },
      ]);
    });

    test('should return an error if tag is an empty string', () => {
      expect(
        validateConfig({ ...MINIMUM_VALID_CONFIG, snapshot: { tag: '' } }),
      ).toEqual([
        {
          message: 'Too small: expected string to have >=1 characters',
          location: { kind: 'json', value: 'snapshot.tag' },
        },
      ]);
    });

    test('should return an error if tag is whitespace only', () => {
      expect(
        validateConfig({ ...MINIMUM_VALID_CONFIG, snapshot: { tag: '  ' } }),
      ).toEqual([
        {
          message: 'Too small: expected string to have >=1 characters',
          location: { kind: 'json', value: 'snapshot.tag' },
        },
      ]);
    });

    test('should return an error if tag is "latest"', () => {
      expect(
        validateConfig({
          ...MINIMUM_VALID_CONFIG,
          snapshot: { tag: 'latest' },
        }),
      ).toEqual([
        {
          message: 'Must not be "latest" for a snapshot release',
          location: { kind: 'json', value: 'snapshot.tag' },
        },
      ]);
    });

    test('should return an error if tag is not a valid npm dist-tag', () => {
      expect(
        validateConfig({ ...MINIMUM_VALID_CONFIG, snapshot: { tag: 'v1' } }),
      ).toEqual([
        {
          message:
            'Must not be a valid SemVer range — npm refuses tags like "v1" or "1.x". Use a name such as "v1-lts" or "latest-1"',
          location: { kind: 'json', value: 'snapshot.tag' },
        },
      ]);
      expect(
        validateConfig({ ...MINIMUM_VALID_CONFIG, snapshot: { tag: 'pr/1' } }),
      ).toEqual([
        {
          message:
            'Must be a valid npm dist-tag: letters, digits and URL-safe characters such as "-", "_" and "." only',
          location: { kind: 'json', value: 'snapshot.tag' },
        },
      ]);
    });

    test('should accept a tag with surrounding whitespace', () => {
      expect(
        validateConfig({
          ...MINIMUM_VALID_CONFIG,
          snapshot: { tag: ' pr-12 ' },
        }),
      ).toEqual([]);
    });

    test('should return an error for unrecognized snapshot keys', () => {
      expect(
        validateConfig({ ...MINIMUM_VALID_CONFIG, snapshot: { extra: 1 } }),
      ).toEqual([
        {
          message: 'Unknown key "extra"',
          location: { kind: 'json', value: 'snapshot' },
        },
      ]);
    });
  });

  // Each config below is parsed from JSON text: only there is "__proto__" an
  // own key, as it is when the config file is read.
  describe('a "__proto__" name', () => {
    test('should return an error if a prerelease stage is named "__proto__"', () => {
      expect(
        validateConfig(
          JSON.parse(`{
            "releaseFlows": {
              "next": {
                "type": "prerelease",
                "stableReleaseBranch": "main",
                "prereleaseStages": {
                  "__proto__": { "tag": "next", "releaseBranch": "next" }
                },
                "include": ["some-package"]
              }
            }
          }`),
        ),
      ).toEqual([
        {
          message:
            '"__proto__" is a reserved name and cannot be used for prerelease stage name',
          location: {
            kind: 'json',
            value: 'releaseFlows.next.prereleaseStages.__proto__',
          },
        },
      ]);
    });

    test('should return an error if a change preset is named "__proto__"', () => {
      expect(
        validateConfig(
          JSON.parse(`{
            "releaseFlows": {
              "main": {
                "type": "stable",
                "releaseBranch": "main",
                "include": ["some-package"]
              }
            },
            "changePresets": {
              "__proto__": {
                "description": "Fix",
                "bumpType": "patch",
                "changelogCategoryLabel": "Fixes"
              }
            }
          }`),
        ),
      ).toEqual([
        {
          message:
            '"__proto__" is a reserved name and cannot be used for change preset name',
          location: { kind: 'json', value: 'changePresets.__proto__' },
        },
      ]);
    });

    test('should return the flow name error if a release flow is named "__proto__"', () => {
      expect(
        validateConfig(
          JSON.parse(`{
            "releaseFlows": {
              "main": {
                "type": "stable",
                "releaseBranch": "main",
                "include": ["some-package"]
              },
              "__proto__": {
                "type": "stable",
                "releaseBranch": "docs",
                "include": ["docs"]
              }
            }
          }`),
        ),
      ).toEqual([
        {
          message:
            'Flow name must contain only letters, digits, "-", "_" and ".", and must start with a letter or digit',
          location: { kind: 'json', value: 'releaseFlows.__proto__' },
        },
      ]);
    });

    test('should report every "__proto__" name of one config', () => {
      expect(
        validateConfig(
          JSON.parse(`{
            "releaseFlows": {
              "next": {
                "type": "prerelease",
                "stableReleaseBranch": "main",
                "prereleaseStages": { "__proto__": 1 },
                "include": ["some-package"]
              }
            },
            "changePresets": { "__proto__": 1 }
          }`),
        ),
      ).toEqual([
        {
          message:
            '"__proto__" is a reserved name and cannot be used for change preset name',
          location: { kind: 'json', value: 'changePresets.__proto__' },
        },
        {
          message:
            '"__proto__" is a reserved name and cannot be used for prerelease stage name',
          location: {
            kind: 'json',
            value: 'releaseFlows.next.prereleaseStages.__proto__',
          },
        },
      ]);
    });
  });

  describe('valid configs', () => {
    test('should not return error for minimum valid config', () => {
      expect(validateConfig(MINIMUM_VALID_CONFIG)).toEqual([]);
    });

    test('should not return an error for a valid config with maximum feature usage', () => {
      expect(validateConfig(EXTENSIVE_CONFIG)).toEqual([]);
    });
  });
});
