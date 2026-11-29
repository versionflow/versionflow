import type { RegistryOverride } from '../../shared/types/publish.js';

/**
 * The `publish` arguments that pin a publish to one registry. The scoped form
 * is needed too: a `@scope:registry` entry in the project's npmrc outranks the
 * plain `--registry` flag for scoped packages.
 */
export function getRegistryOverrideArgs(
  registryOverride: RegistryOverride | undefined,
): string[] {
  if (!registryOverride) {
    return [];
  }

  const { url, scope } = registryOverride;

  return ['--registry', url, ...(scope ? [`--${scope}:registry=${url}`] : [])];
}
