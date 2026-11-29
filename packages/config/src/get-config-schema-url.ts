import { buildConfigSchemaUrl } from './domain/json-schema/index.js';
import { readPackageIdentity } from './effects/process/index.js';

/**
 * The unpkg URL of the JSON Schema published with this exact version of
 * `@versionflow/config`, for the `$schema` key of `config.json`.
 */
export function getConfigSchemaUrl(): string {
  return buildConfigSchemaUrl(readPackageIdentity());
}
