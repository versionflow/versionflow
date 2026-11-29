import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import yaml from 'js-yaml';

export type PackageManagerName = 'pnpm' | 'npm' | 'yarn';

type WorkspaceRoot = {
  /** Globs covering exactly the directories the fixture's packages landed in. */
  workspaceGlobs: string[];
  catalog?: Record<string, string>;
  catalogs?: Record<string, Record<string, string>>;
};

export type PackageManagerProfile = {
  /** Version written into the root `packageManager` field — what detection keys on. */
  packageManagerField: string;
  /**
   * Whether this manager understands `catalog:` specifiers. When it does not,
   * the fixture builder resolves them to concrete ranges instead of writing
   * a manifest the manager cannot publish.
   */
  supportsCatalogs: boolean;
  writeWorkspaceRoot(dir: string, root: WorkspaceRoot): Promise<void>;
  /** `scopes` are the `@scope` prefixes of the fixture's own package names. */
  writeRegistryConfig(
    dir: string,
    registryUrl: string,
    scopes: string[],
  ): Promise<void>;
  /** `.gitignore` entries for what this manager generates in the fixture. */
  gitignore?: string[];
  /**
   * Runs once every package is on disk, before the fixture's commit — for a
   * manager that refuses to publish from a workspace it has never installed.
   */
  finalize?(dir: string): Promise<void>;
};

async function writeNpmrc(
  dir: string,
  registryUrl: string,
  scopes: string[],
): Promise<void> {
  const { host } = new URL(registryUrl);

  await writeFile(
    path.join(dir, '.npmrc'),
    [
      `registry=${registryUrl}`,
      // One scope-specific line per scope the fixture uses. It takes
      // precedence over the generic `registry=` line, so a scoped fixture
      // package never resolves against another registry.
      ...scopes.map((scope) => `${scope}:registry=${registryUrl}`),
      `//${host}/:_authToken=e2e`,
      // Keep the developer's real ~/.npm free of fixture packages, and stop a
      // previous run's metadata being served to this one.
      `cache=${path.join(dir, '.npm-cache')}`,
      // Both npm and pnpm shell out through npm's registry-fetch, which
      // retries a connection refusal twice with exponential backoff
      // (~70s total) before giving up. Fixtures run against a local
      // Verdaccio instance where a failed connection is a real failure, not
      // a transient blip worth retrying — so disable retries to keep
      // failure-path tests fast and deterministic.
      'fetch-retries=0',
      '',
    ].join('\n'),
    'utf-8',
  );
}

const PNPM_PACKAGE_MANAGER_FIELD = 'pnpm@10.27.0';
const NPM_PACKAGE_MANAGER_FIELD = 'npm@11.6.2';
const YARN_PACKAGE_MANAGER_FIELD = 'yarn@4.18.1';

/**
 * Yarn Berry ignores `.npmrc`; its registry, auth and network settings live
 * in `.yarnrc.yml`. Without `unsafeHttpWhitelist` (empty by default) Yarn
 * refuses the plain-http local registry outright. A scope never needs pinning:
 * unlike npm, Yarn resolves every scope without an `npmScopes` entry against
 * `npmRegistryServer`, and publishes it there.
 */
async function writeYarnrc(dir: string, registryUrl: string): Promise<void> {
  const { hostname } = new URL(registryUrl);

  await writeFile(
    path.join(dir, '.yarnrc.yml'),
    yaml.dump({
      npmRegistryServer: registryUrl,
      unsafeHttpWhitelist: [hostname],
      npmAuthToken: 'e2e',
      enableTelemetry: false,
      // A refused connection is a real failure here, as in the npm profile.
      httpRetry: 0,
    }),
    'utf-8',
  );
}

/**
 * `yarn install` for a fixture with no third-party dependencies: it only
 * writes `yarn.lock` and the install state, which `yarn npm publish` needs
 * before it will pack a workspace. `--no-immutable` because CI=1 turns
 * immutable installs on, and the lockfile does not exist yet. `YARN_*`
 * variables from the caller's shell are dropped for the reason `runCli` drops
 * `npm_config_*`.
 */
function yarnInstall(dir: string): Promise<void> {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) => !key.toUpperCase().startsWith('YARN_'),
    ),
  );

  return new Promise((resolve, reject) => {
    const child = spawn('yarn', ['install', '--no-immutable'], {
      cwd: dir,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';

    child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
    child.on('error', (error) => {
      reject(
        new Error(
          `Could not run \`yarn\` for a Yarn fixture — is Yarn on PATH (corepack)? ${error.message}`,
          { cause: error },
        ),
      );
    });
    child.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(
          new Error(
            `yarn install failed in fixture ${dir} (exit ${String(code)}):\n${output}`,
          ),
        );
      }
    });
  });
}

export const packageManagerProfiles: Record<
  PackageManagerName,
  PackageManagerProfile
> = {
  pnpm: {
    packageManagerField: PNPM_PACKAGE_MANAGER_FIELD,
    supportsCatalogs: true,
    async writeWorkspaceRoot(dir, { workspaceGlobs, catalog, catalogs }) {
      await writeFile(
        path.join(dir, 'package.json'),
        JSON.stringify(
          {
            name: 'fixture-root',
            private: true,
            version: '0.0.0',
            packageManager: PNPM_PACKAGE_MANAGER_FIELD,
          },
          null,
          2,
        ) + '\n',
        'utf-8',
      );

      await writeFile(
        path.join(dir, 'pnpm-workspace.yaml'),
        yaml.dump({
          packages: workspaceGlobs,
          ...(catalog ? { catalog } : {}),
          ...(catalogs ? { catalogs } : {}),
        }),
        'utf-8',
      );
    },
    writeRegistryConfig: writeNpmrc,
  },

  npm: {
    packageManagerField: NPM_PACKAGE_MANAGER_FIELD,
    supportsCatalogs: false,
    async writeWorkspaceRoot(dir, { workspaceGlobs }) {
      await writeFile(
        path.join(dir, 'package.json'),
        JSON.stringify(
          {
            name: 'fixture-root',
            private: true,
            version: '0.0.0',
            packageManager: NPM_PACKAGE_MANAGER_FIELD,
            workspaces: workspaceGlobs,
          },
          null,
          2,
        ) + '\n',
        'utf-8',
      );

      // `@manypkg/get-packages` probes for a lockfile to identify an npm
      // workspace. Without one it silently falls back to its single-package
      // `root` tool and reports no workspace packages at all. Contents are
      // irrelevant — only existence is checked.
      await writeFile(path.join(dir, 'package-lock.json'), '{}\n', 'utf-8');
    },
    writeRegistryConfig: writeNpmrc,
  },

  yarn: {
    packageManagerField: YARN_PACKAGE_MANAGER_FIELD,
    supportsCatalogs: false,
    async writeWorkspaceRoot(dir, { workspaceGlobs }) {
      await writeFile(
        path.join(dir, 'package.json'),
        JSON.stringify(
          {
            name: 'fixture-root',
            private: true,
            version: '0.0.0',
            packageManager: YARN_PACKAGE_MANAGER_FIELD,
            workspaces: workspaceGlobs,
          },
          null,
          2,
        ) + '\n',
        'utf-8',
      );
    },
    writeRegistryConfig: (dir, registryUrl) => writeYarnrc(dir, registryUrl),
    // The lockfile is committed, as in a real Berry repo; the install state
    // and Plug'n'Play loader are regenerated on demand.
    gitignore: ['.yarn', '.pnp.*'],
    finalize: yarnInstall,
  },
};
