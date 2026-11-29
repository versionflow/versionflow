import { changePresetSchema } from './change-preset-schema.js';
import { rejectProtoKey } from './reject-proto-key.js';
import { releaseFlowSchema } from './release-flow-schema.js';
import { snapshotConfigSchema } from './snapshot-config-schema.js';
import z from 'zod';

const FLOW_NAME_PROBLEM =
  'Flow name must contain only letters, digits, "-", "_" and ".", and must start with a letter or digit';

/**
 * A release flow name. It is used as a directory name under `.versionflow/`
 * (changesets and `state.json` live there), so it must be a plain name that
 * cannot point anywhere else: no path separators, and no leading "." or "-".
 */
const flowNameSchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]*$/, {
  error: FLOW_NAME_PROBLEM,
});

// `.meta()` keys other than `description` below only shape the generated JSON
// Schema (see `build-config-json-schema.ts`). They mirror refinements that
// `z.toJSONSchema` cannot carry over, so editors flag the same mistakes.
export const configSchema = z.strictObject({
  // Lets editors find the JSON Schema. Resolution ignores it.
  $schema: z
    .string()
    .describe('The JSON Schema this file follows, for editor support.')
    .optional(),
  changePresets: rejectProtoKey(
    '"__proto__" is a reserved name and cannot be used for change preset name',
    z.record(z.string(), changePresetSchema),
  )
    .meta({
      description:
        'Named presets the `changeset` command can apply. The key is the preset name. `__proto__` is reserved.',
      propertyNames: { not: { const: '__proto__' } },
    })
    .optional(),
  snapshot: snapshotConfigSchema.optional(),
  releaseFlows: rejectProtoKey(
    FLOW_NAME_PROBLEM,
    z.record(flowNameSchema, releaseFlowSchema),
  )
    .refine((record) => Object.keys(record).length > 0, {
      message: 'At least one release flow must be defined',
    })
    .meta({
      description:
        'The release flows. Needs at least one entry. The key is the flow name: letters, digits, "-", "_" and ".", starting with a letter or digit.',
      minProperties: 1,
    }),
});
