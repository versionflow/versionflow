import { addDistTagIssue } from './add-dist-tag-issue.js';
import { getDistTagProblem } from './get-dist-tag-problem.js';
import semver from 'semver';
import z from 'zod';

/**
 * Accepts a tag that is a usable dist-tag and also a valid SemVer prerelease
 * identifier (`next` in `1.2.0-next.0`); `next_1` and `beta.01` are rejected.
 * The dist-tag rules are checked first, and one problem is reported per tag.
 */
const prereleaseStageTagSchema = z.string().superRefine((tag, ctx) => {
  if (addDistTagIssue(tag, ctx, getDistTagProblem)) {
    return;
  }

  if (semver.valid(`0.0.0-${tag}.0`) === null) {
    ctx.addIssue({
      code: 'custom',
      message:
        'Must be a valid SemVer prerelease identifier: letters, digits, "-" and "." only, and no number with a leading zero',
    });
  }
});

export const prereleaseStageSchema = z
  .strictObject({
    tag: prereleaseStageTagSchema.describe(
      'The prerelease suffix, for example `next` in `1.2.0-next.0`, and the dist-tag `publish` releases the stage under. Follows the same rules as `distTag`, and must also be a valid SemVer prerelease identifier: letters, digits, `-` and `.` only, and no number with a leading zero.',
    ),
    releaseBranch: z
      .string()
      .nonempty()
      .describe('The branch this stage releases from. Must not be empty.'),
  })
  .describe('A prerelease stage.');
