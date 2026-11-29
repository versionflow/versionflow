import type { VersionflowConfig } from '@versionflow/config';
import { getConfigSchemaUrl } from '@versionflow/config';

/**
 * A copy of `config` with `$schema` as its first key: the URL of the schema
 * published with the installed `@versionflow/config`.
 */
export function withSchemaReference(
  config: VersionflowConfig,
): VersionflowConfig {
  return { $schema: getConfigSchemaUrl(), ...config };
}
