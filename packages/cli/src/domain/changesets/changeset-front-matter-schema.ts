import z from 'zod';

import type { ChangesetFrontMatter } from '../../shared/types/changeset.js';

export const changesetFrontMatterSchema = z
  .strictObject({
    bumpType: z
      .enum(['patch', 'minor', 'major'], {
        error: 'Must be one of the following: "patch", "minor", "major"',
      })
      .optional(),
    packages: z.array(z.string()).nonempty({
      error: 'Must be a non-empty array of package names',
    }),
    changelogCategoryLabel: z
      .string()
      .nonempty({
        error: 'Must not be an empty string',
      })
      .optional(),
    excludeFromChangelog: z.boolean().optional(),
  })
  .superRefine((frontMatter, ctx) => {
    // A changeset excluded from the changelog records a change that ships
    // nothing, so it must carry neither a bump type nor a category label.
    if (frontMatter.excludeFromChangelog === true) {
      if (frontMatter.bumpType !== undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['bumpType'],
          message: 'Must not be set if "excludeFromChangelog" is "true"',
        });
      }

      if (frontMatter.changelogCategoryLabel !== undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['changelogCategoryLabel'],
          message: 'Must not be set if "excludeFromChangelog" is "true"',
        });
      }

      return;
    }

    if (frontMatter.bumpType === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['bumpType'],
        message: 'Property is required if "excludeFromChangelog" is not "true"',
      });
    }

    if (frontMatter.changelogCategoryLabel === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['changelogCategoryLabel'],
        message: 'Property is required if "excludeFromChangelog" is not "true"',
      });
    }
  }) satisfies z.ZodType<ChangesetFrontMatter>;
