import { addDistTagIssue } from './add-dist-tag-issue.js';
import { getDistTagProblem } from './get-dist-tag-problem.js';
import { prereleaseStageSchema } from './prerelease-stage-schema.js';
import { rejectProtoKey } from './reject-proto-key.js';
import z from 'zod';

// `.meta()` keys other than `description` below only shape the generated JSON
// Schema (see `build-config-json-schema.ts`). They mirror refinements that
// `z.toJSONSchema` cannot carry over, so editors flag the same mistakes.

const includeSchema = z
  .array(z.string())
  .nonempty({
    error: 'At least one package must be specified for a release flow',
  })
  .describe('Package names that belong to the flow. Needs at least one.');

const sameVersionPackagesSchema = z
  .array(
    z.array(z.string()).min(2, {
      error:
        'The array of packages that share a version should contain at least 2 items',
    }),
  )
  .describe(
    'Batches of packages that always share a version. Each batch needs at least 2 packages, every package must also be in `include`, and a package can appear in one batch only.',
  )
  .optional();

const gitTagsSchema = z
  .boolean()
  .describe(
    '`publish` creates a local git tag `<package name>@<version>` for each package of the flow. Defaults to `true`.',
  )
  .optional();

const distTagSchema = z.string().superRefine((tag, ctx) => {
  addDistTagIssue(tag, ctx, getDistTagProblem);
});

const stableFlowSchema = z
  .strictObject({
    type: z.literal('stable').describe('Selects the stable flow.'),
    releaseBranch: z
      .string()
      .nonempty()
      .describe('The branch this flow releases from. Must not be empty.'),
    distTag: distTagSchema
      .optional()
      .describe(
        'The dist-tag `publish` releases this flow under. Defaults to `latest`.',
      ),
    include: includeSchema,
    sameVersionPackages: sameVersionPackagesSchema,
    gitTags: gitTagsSchema,
  })
  .describe('A release flow that releases plain SemVer from one branch.');

const prereleaseFlowSchema = z
  .strictObject({
    type: z.literal('prerelease').describe('Selects the prerelease flow.'),
    stableReleaseBranch: z
      .string()
      .nonempty()
      .describe(
        'The branch that releases the stable version. Must not be empty.',
      ),
    prereleaseStages: rejectProtoKey(
      '"__proto__" is a reserved name and cannot be used for prerelease stage name',
      z.record(z.string(), prereleaseStageSchema),
    )
      .refine((record) => !Object.keys(record).includes('stable'), {
        error:
          '"stable" is a reserved name and cannot be used for prerelease stage name',
      })
      .meta({
        description:
          'The named stages. The key is the stage name. It can be an empty object. `stable` and `__proto__` are reserved.',
        propertyNames: { not: { enum: ['stable', '__proto__'] } },
      }),
    include: includeSchema,
    sameVersionPackages: sameVersionPackagesSchema,
    gitTags: gitTagsSchema,
  })
  .refine(
    (prereleaseConfig) => {
      const encounteredBranches = new Set([
        prereleaseConfig.stableReleaseBranch,
      ]);

      for (const stage of Object.values(prereleaseConfig.prereleaseStages)) {
        if (encounteredBranches.has(stage.releaseBranch)) {
          return false;
        }
        encounteredBranches.add(stage.releaseBranch);
      }

      return true;
    },
    {
      error:
        'Multiple release stages in the same flow cannot use the same branch',
    },
  )
  .describe(
    'A release flow with named prerelease stages, each on its own branch, plus a stable release branch.',
  );

export const releaseFlowSchema = z.discriminatedUnion(
  'type',
  [stableFlowSchema, prereleaseFlowSchema],
  {
    error: 'Invalid release flow type. Expected one of: "prerelease", "stable"',
  },
);
