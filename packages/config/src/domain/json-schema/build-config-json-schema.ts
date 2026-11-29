import { configSchema } from '../schemas/index.js';
import z from 'zod';

/**
 * The JSON Schema (draft-07) for `.versionflow/config.json`, generated from
 * the zod schema. It describes what users write (the input shape), with a
 * title and description added. A refinement appears in it only where the
 * schema files mirror it with `.meta()`.
 */
export function buildConfigJsonSchema(): Record<string, unknown> {
  const { $schema, ...jsonSchema } = z.toJSONSchema(configSchema, {
    target: 'draft-07',
    io: 'input',
    unrepresentable: 'any',
  });

  return {
    $schema,
    title: 'VersionFlow config',
    description:
      'Configuration for VersionFlow, read from `.versionflow/config.json`. See https://versionflow.github.io/versionflow/reference/config',
    ...jsonSchema,
  };
}
