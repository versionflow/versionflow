import type {
  PackageManagerAdapter,
  PublishedPackageInfo,
  RegistryOverride,
} from '../../shared/types/publish.js';
import { isYarnPackageNotFoundError } from './is-yarn-package-not-found-error.js';
import { parsePublishedPackageInfo } from './parse-published-package-info.js';
import { parseRegistryConfigValue } from './parse-registry-config-value.js';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { readYarnScopePublishRegistry } from './read-yarn-scope-publish-registry.js';
import { RegistryQueryError } from './registry-query-error.js';
import { runCommand } from './run-command.js';
import { stripVTControlCharacters } from 'node:util';

/** Yarn Berry's default `npmRegistryServer`, used when nothing is configured. */
const DEFAULT_YARN_REGISTRY_URL = 'https://registry.yarnpkg.com';

/**
 * The publish adapter for Yarn Berry (2+): registry queries and publishing
 * through the `yarn npm` commands, which read `.yarnrc.yml` and `YARN_*`
 * variables, never `.npmrc`.
 */
export function createYarnBerryAdapter(): PackageManagerAdapter {
  return {
    name: 'yarn',

    /**
     * Reads Yarn's fetch registry (`npmScopes.<scope>.npmRegistryServer`, then
     * `npmRegistryServer`), as every `yarn npm info` does. An override only
     * replaces `npmRegistryServer`: a scope's `npmRegistryServer` still wins.
     */
    async getPublishedPackageInfo(
      pkgName: string,
      registryOverride?: RegistryOverride,
    ): Promise<PublishedPackageInfo> {
      const env = getYarnRegistryOverrideEnv(registryOverride);
      const { stdout, stderr, exitCode, signal } = await runCommand(
        'yarn',
        ['npm', 'info', pkgName, '--fields', 'versions,dist-tags', '--json'],
        env ? { env } : {},
      );

      if (signal !== undefined) {
        throw new RegistryQueryError(
          pkgName,
          `yarn npm info was terminated by ${signal}`,
        );
      }

      if (exitCode !== 0) {
        if (isYarnPackageNotFoundError({ stdout, stderr })) {
          return { versions: [], distTags: {} };
        }
        throw new RegistryQueryError(
          pkgName,
          stderr.trim() ||
            stdout.trim() ||
            `yarn exited with code ${String(exitCode)}`,
        );
      }

      return parseYarnPublishedPackageInfo(stdout);
    },

    async publish(
      pkgDir: string,
      tag: string,
      registryOverride?: RegistryOverride,
      options?: { abortSignal?: AbortSignal },
    ): Promise<void> {
      if (registryOverride) {
        await assertYarnRegistryOverrideHonoured(pkgDir, registryOverride);
      }

      const env = getYarnRegistryOverrideEnv(registryOverride);

      // `yarn npm publish` runs no git checks, so unlike pnpm there is nothing
      // to bypass. `workspace:` ranges and `publishConfig` are applied by Yarn.
      const { exitCode, signal } = await runCommand(
        'yarn',
        ['npm', 'publish', '--tag', tag],
        {
          cwd: pkgDir,
          inheritStdio: true,
          abortSignal: options?.abortSignal,
          ...(env ? { env } : {}),
        },
      );

      if (signal !== undefined) {
        throw new Error(
          `yarn npm publish was terminated by ${signal} in ${pkgDir}`,
        );
      }

      if (exitCode !== 0) {
        throw new Error(
          `yarn npm publish failed with exit code ${String(exitCode)} in ${pkgDir}`,
        );
      }
    },

    /**
     * Where `yarn npm publish` sends a package with no `publishConfig.registry`:
     * the scope's `npmPublishRegistry`, then `npmPublishRegistry`, then
     * `npmRegistryServer`. Yarn prints `null` for an unset setting, in bold
     * when it colours its output (always on GitHub Actions).
     */
    async getConfiguredRegistryUrl(scope: string | undefined): Promise<string> {
      const readConfig = async (key: string): Promise<string | undefined> => {
        const result = await runCommand('yarn', ['config', 'get', key]);

        return parseRegistryConfigValue({
          ...result,
          stdout: stripVTControlCharacters(result.stdout),
        });
      };

      const scopedRegistryUrl = scope
        ? await readYarnScopePublishRegistry(scope)
        : undefined;

      return (
        scopedRegistryUrl ??
        (await readConfig('npmPublishRegistry')) ??
        (await readConfig('npmRegistryServer')) ??
        DEFAULT_YARN_REGISTRY_URL
      );
    },
  };
}

/**
 * The environment that points `yarn npm publish` at one registry. Yarn has no
 * `--registry` flag and ignores `.npmrc` and `npm_config_*`, but reads any
 * setting from a `YARN_*` variable, which outranks `.yarnrc.yml`.
 *
 * Both settings are needed: Yarn publishes to `npmPublishRegistry` when it is
 * set and falls back to `npmRegistryServer` otherwise. Neither reaches past a
 * `publishConfig.registry` in the manifest or an `npmScopes.<scope>` publish
 * registry, and Yarn cannot set a map like `npmScopes` from the environment;
 * `assertYarnRegistryOverrideHonoured` catches those cases.
 */
function getYarnRegistryOverrideEnv(
  registryOverride: RegistryOverride | undefined,
): Record<string, string> | undefined {
  if (!registryOverride) {
    return undefined;
  }

  return {
    YARN_NPM_REGISTRY_SERVER: registryOverride.url,
    YARN_NPM_PUBLISH_REGISTRY: registryOverride.url,
  };
}

/**
 * Parse the stdout of `yarn npm info <pkg> --fields versions,dist-tags --json`.
 * Yarn prints one JSON object per package on its own line,
 * `{"name":"pkg","versions":["1.0.0"],"dist-tags":{"latest":"1.0.0"}}`, which
 * has the shape `npm view` prints for the same two fields.
 */
function parseYarnPublishedPackageInfo(stdout: string): PublishedPackageInfo {
  const firstLine = stdout
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line !== '');

  return parsePublishedPackageInfo(firstLine ?? '');
}

/**
 * Throw unless `yarn npm publish` in `pkgDir` will really go to the override
 * registry. Yarn picks the publish registry in this order:
 *
 * 1. `publishConfig.registry` in the package's manifest
 * 2. `npmScopes.<scope>.npmPublishRegistry`
 * 3. `npmPublishRegistry`, then `npmRegistryServer`
 *
 * The override environment only reaches 3. A manifest that already names the
 * override registry passes whatever the scope says. Throws when the manifest
 * names another registry, or when it names none and the override's scope has
 * an `npmPublishRegistry` other than the override.
 */
async function assertYarnRegistryOverrideHonoured(
  pkgDir: string,
  { url, scope }: RegistryOverride,
): Promise<void> {
  const manifestRegistry = await readManifestPublishRegistry(pkgDir);

  if (manifestRegistry !== undefined) {
    if (sameRegistry(manifestRegistry, url)) {
      return;
    }

    throw new Error(
      `Cannot publish ${pkgDir} to ${url} with Yarn: its package.json sets publishConfig.registry to ${manifestRegistry}, which Yarn always prefers.`,
    );
  }

  if (scope === undefined) {
    return;
  }

  const scopeRegistry = await readYarnScopePublishRegistry(scope, pkgDir);

  if (scopeRegistry !== undefined && !sameRegistry(scopeRegistry, url)) {
    throw new Error(
      `Cannot publish ${pkgDir} to ${url} with Yarn: npmScopes.${scope.replace(/^@/, '')}.npmPublishRegistry is ${scopeRegistry}, which Yarn prefers over any environment override. Set publishConfig.registry in the package.json instead.`,
    );
  }
}

function sameRegistry(a: string, b: string): boolean {
  return a.replace(/\/+$/, '') === b.replace(/\/+$/, '');
}

async function readManifestPublishRegistry(
  pkgDir: string,
): Promise<string | undefined> {
  const manifest: unknown = JSON.parse(
    await readFile(path.join(pkgDir, 'package.json'), 'utf-8'),
  );

  if (
    typeof manifest !== 'object' ||
    manifest === null ||
    !('publishConfig' in manifest) ||
    typeof manifest.publishConfig !== 'object' ||
    manifest.publishConfig === null ||
    !('registry' in manifest.publishConfig)
  ) {
    return undefined;
  }

  const { registry } = manifest.publishConfig;

  return typeof registry === 'string' && registry !== '' ? registry : undefined;
}
