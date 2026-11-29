import { runCommand } from './run-command.js';

/**
 * The publish registry Yarn has configured for one scope, from
 * `npmScopes.<scope>.npmPublishRegistry`. Yarn keys `npmScopes` without the
 * `@`, and `yarn config get` cannot address a nested key, so the whole map is
 * read as JSON. Yarn prints `undefined` when the map is empty.
 *
 * Only `npmPublishRegistry` is read: a scope's `npmRegistryServer` steers
 * installs and `yarn npm info`, but `yarn npm publish` skips it and falls back
 * to the top-level publish registry.
 */
export async function readYarnScopePublishRegistry(
  scope: string,
  cwd?: string,
): Promise<string | undefined> {
  const { stdout, exitCode } = await runCommand(
    'yarn',
    ['config', 'get', 'npmScopes', '--json'],
    cwd === undefined ? {} : { cwd },
  );

  if (exitCode !== 0) {
    return undefined;
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(stdout.trim());
  } catch {
    return undefined;
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return undefined;
  }

  const scopeConfig: unknown = (parsed as Record<string, unknown>)[
    scope.replace(/^@/, '')
  ];

  if (
    typeof scopeConfig !== 'object' ||
    scopeConfig === null ||
    !('npmPublishRegistry' in scopeConfig)
  ) {
    return undefined;
  }

  const { npmPublishRegistry } = scopeConfig;

  return typeof npmPublishRegistry === 'string' && npmPublishRegistry !== ''
    ? npmPublishRegistry
    : undefined;
}
