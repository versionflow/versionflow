import { versionBumpTypeSchema } from './version-bump-type-schema.js';
import z from 'zod';

// `.meta()` keys other than `description` below only shape the generated JSON
// Schema (see `build-config-json-schema.ts`). They mirror refinements that
// `z.toJSONSchema` cannot carry over, so editors flag the same mistakes.
export const changePresetSchema = z
  .strictObject({
    description: z.string().describe('Text shown when you pick the preset.'),
    bumpType: versionBumpTypeSchema
      .describe(
        'The bump the preset applies. Required unless `excludeFromChangelog` is `true`, and must be unset when it is.',
      )
      .optional(),
    excludeFromChangelog: z
      .boolean()
      .describe(
        'When `true`, the change causes no bump and no changelog entry.',
      )
      .optional(),
    changelogCategoryLabel: z
      .string()
      .nonempty({
        error: 'Must not be an empty string',
      })
      .describe(
        'The changelog heading. Must not be empty. Required unless `excludeFromChangelog` is `true`, and must be unset when it is.',
      )
      .optional(),
  })
  .superRefine((preset, ctx) => {
    // A preset excluded from the changelog produces no release at all, so a
    // bump type or a category label would contradict it.
    if (preset.excludeFromChangelog === true) {
      if (preset.bumpType !== undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['bumpType'],
          message: 'Must not be set if "excludeFromChangelog" is "true"',
        });
      }

      if (preset.changelogCategoryLabel !== undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['changelogCategoryLabel'],
          message: 'Must not be set if "excludeFromChangelog" is "true"',
        });
      }

      return;
    }

    if (preset.bumpType === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['bumpType'],
        message: 'Property is required if "excludeFromChangelog" is not "true"',
      });
    }

    if (preset.changelogCategoryLabel === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['changelogCategoryLabel'],
        message: 'Property is required if "excludeFromChangelog" is not "true"',
      });
    }
  })
  .meta({
    description:
      'A named preset the `changeset` command offers, so you do not retype the bump type and label.',
    if: {
      properties: { excludeFromChangelog: { const: true } },
      required: ['excludeFromChangelog'],
    },
    then: {
      not: {
        anyOf: [
          { required: ['bumpType'] },
          { required: ['changelogCategoryLabel'] },
        ],
      },
    },
    else: { required: ['bumpType', 'changelogCategoryLabel'] },
  });
