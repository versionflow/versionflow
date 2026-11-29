import { addDistTagIssue } from './add-dist-tag-issue.js';
import { getSnapshotTagProblem } from './get-snapshot-tag-problem.js';
import z from 'zod';

export const snapshotConfigSchema = z
  .strictObject({
    registry: z
      .url({ protocol: /^https?$/ })
      .describe(
        'The registry `publish-snapshot` publishes to. Must be an `http` or `https` URL.',
      )
      .optional(),
    tag: z
      .string()
      .trim()
      .nonempty()
      .superRefine((tag, ctx) => {
        // An empty tag is already reported by `nonempty()`.
        if (tag !== '') {
          addDistTagIssue(tag, ctx, getSnapshotTagProblem);
        }
      })
      .meta({
        description:
          'The dist-tag for snapshots. Must not be empty after trimming, must be a valid npm dist-tag and must not be `latest`. Defaults to `snapshot`.',
        not: { const: 'latest' },
      })
      .optional(),
  })
  .describe(
    'Defaults for `publish-snapshot`. Flags on `publish-snapshot` override both values.',
  );
