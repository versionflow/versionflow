import { DEFAULT_REGISTRY_URL } from './default-registry-url.js';
import type {
  PackageManagerAdapter,
  PublishedPackageInfo,
  RegistryOverride,
} from '../../shared/types/publish.js';
import { isPackageNotFoundError } from './is-package-not-found-error.js';
import { parsePublishedPackageInfo } from './parse-published-package-info.js';
import { parseRegistryConfigValue } from './parse-registry-config-value.js';
import { getRegistryOverrideArgs } from './get-registry-override-args.js';
import { RegistryQueryError } from './registry-query-error.js';
import { runCommand } from './run-command.js';

/**
 * The publish adapter for the pnpm CLI: registry queries and `pnpm publish`.
 */
export function createPnpmAdapter(): PackageManagerAdapter {
  return {
    name: 'pnpm',

    async getPublishedPackageInfo(
      pkgName: string,
      registryOverride?: RegistryOverride,
    ): Promise<PublishedPackageInfo> {
      const { stdout, stderr, exitCode, signal } = await runCommand('pnpm', [
        'view',
        pkgName,
        'versions',
        'dist-tags',
        '--json',
        ...getRegistryOverrideArgs(registryOverride),
      ]);

      if (signal !== undefined) {
        throw new RegistryQueryError(
          pkgName,
          `pnpm view was terminated by ${signal}`,
        );
      }

      if (exitCode !== 0) {
        if (isPackageNotFoundError({ stdout, stderr })) {
          return { versions: [], distTags: {} };
        }
        throw new RegistryQueryError(
          pkgName,
          stderr.trim() || `pnpm exited with code ${String(exitCode)}`,
        );
      }

      return parsePublishedPackageInfo(stdout);
    },

    async publish(
      pkgDir: string,
      tag: string,
      registryOverride?: RegistryOverride,
      options?: { abortSignal?: AbortSignal },
    ): Promise<void> {
      // `--no-git-checks` turns off pnpm's own refusal to publish from a dirty
      // tree or from a branch other than its `publish-branch`.
      const { exitCode, signal } = await runCommand(
        'pnpm',
        [
          'publish',
          '--tag',
          tag,
          '--no-git-checks',
          ...getRegistryOverrideArgs(registryOverride),
        ],
        { cwd: pkgDir, inheritStdio: true, abortSignal: options?.abortSignal },
      );

      if (signal !== undefined) {
        throw new Error(
          `pnpm publish was terminated by ${signal} in ${pkgDir}`,
        );
      }

      if (exitCode !== 0) {
        throw new Error(
          `pnpm publish failed with exit code ${String(exitCode)} in ${pkgDir}`,
        );
      }
    },
    /**
     * Resolved from the process's working directory, the same place
     * `getPublishedPackageInfo` queries from, so what is reported is what was
     * asked. See `createRegistryUrlResolver` for why this is not per package.
     */
    async getConfiguredRegistryUrl(scope: string | undefined): Promise<string> {
      const readConfig = async (key: string): Promise<string | undefined> =>
        parseRegistryConfigValue(
          await runCommand('pnpm', ['config', 'get', key]),
        );

      const scopedRegistryUrl = scope
        ? await readConfig(`${scope}:registry`)
        : undefined;

      return (
        scopedRegistryUrl ??
        (await readConfig('registry')) ??
        DEFAULT_REGISTRY_URL
      );
    },
  };
}
