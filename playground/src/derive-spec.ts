import type {
  FixturePackage,
  FixtureSpec,
  PackageManagerName,
} from '@versionflow/test-fixtures/fixture';

import { detect } from 'package-manager-detector';
import { getPackages } from '@manypkg/get-packages';
import {
  packageManagerProfiles,
  runGit,
} from '@versionflow/test-fixtures/fixture';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import yaml from 'js-yaml';

export type DeriveOptions = {
  /** Copy the repo's `.versionflow/config.json` when it has one. */
  includeConfig?: boolean;
  /** Override the detected package manager, for repos using an unsupported one. */
  packageManager?: PackageManagerName;
  branch?: string;
};

// Derived from the registered profiles rather than listed by hand, so a new
// profile in `package-manager-profiles.ts` is picked up here automatically.
const SUPPORTED = Object.keys(packageManagerProfiles) as PackageManagerName[];

async function detectPackageManager(
  repoDir: string,
  override: PackageManagerName | undefined,
): Promise<PackageManagerName> {
  if (override) {
    return override;
  }

  const detected = await detect({ cwd: repoDir });

  if (!detected) {
    throw new Error(
      `Could not detect a package manager in ${repoDir}. Pass --package-manager pnpm to model it as pnpm.`,
    );
  }

  const name = detected.name as PackageManagerName;

  if (!SUPPORTED.includes(name)) {
    throw new Error(
      `Detected package manager "${detected.name}", which the playground has no profile for. ` +
        `Pass --package-manager pnpm to model it as pnpm instead.`,
    );
  }

  return name;
}

/**
 * The scanned repo's current branch, or `main` when the repo is not a git
 * checkout or the branch cannot be determined.
 */
async function detectCurrentBranch(repoDir: string): Promise<string> {
  try {
    return await runGit(repoDir, ['rev-parse', '--abbrev-ref', 'HEAD']);
  } catch {
    return 'main';
  }
}

/**
 * pnpm's catalogs, read from the scanned repo's `pnpm-workspace.yaml`.
 *
 * Copied verbatim so the `catalog:` specifiers in the manifests keep working:
 * a fixture that reproduces them without the catalog behind them fails at
 * publish time with ERR_PNPM_CATALOG_ENTRY_NOT_FOUND_FOR_SPEC. A repo without
 * a workspace file, or without catalogs in it, simply has none to copy.
 */
async function readCatalogs(repoDir: string): Promise<{
  catalog?: Record<string, string>;
  catalogs?: Record<string, Record<string, string>>;
}> {
  let raw: string;

  try {
    raw = await readFile(path.join(repoDir, 'pnpm-workspace.yaml'), 'utf-8');
  } catch {
    return {};
  }

  const workspace = yaml.load(raw) as
    | {
        catalog?: Record<string, string>;
        catalogs?: Record<string, Record<string, string>>;
      }
    | undefined
    | null;

  return {
    ...(workspace?.catalog ? { catalog: workspace.catalog } : {}),
    ...(workspace?.catalogs ? { catalogs: workspace.catalogs } : {}),
  };
}

/**
 * Build a fixture spec from a real monorepo. Reproduces shape only — package
 * names, versions, dependency edges, and private flags. Never copies source
 * files, scripts, or node_modules.
 */
export async function deriveSpecFromRepo(
  repoDir: string,
  options: DeriveOptions = {},
): Promise<FixtureSpec> {
  const { packages } = await getPackages(repoDir);

  const fixturePackages: Record<string, FixturePackage> = {};

  for (const pkg of packages) {
    const manifest = pkg.packageJson;

    fixturePackages[manifest.name] = {
      version: manifest.version,
      // Keep the scanned repo's own layout. Flattening everything into
      // `packages/<flattened name>` makes a large monorepo's playground
      // unnavigable, and stops it looking like the repo it was derived from.
      dir: path.relative(repoDir, pkg.dir).split(path.sep).join('/'),
      ...(manifest.private === true ? { private: true } : {}),
      ...(manifest.dependencies ? { deps: { ...manifest.dependencies } } : {}),
      ...(manifest.devDependencies
        ? { devDeps: { ...manifest.devDependencies } }
        : {}),
      ...(manifest.peerDependencies
        ? { peerDeps: { ...manifest.peerDependencies } }
        : {}),
      ...(manifest.optionalDependencies
        ? { optionalDeps: { ...manifest.optionalDependencies } }
        : {}),
    };
  }

  const spec: FixtureSpec = {
    packages: fixturePackages,
    branch: options.branch ?? (await detectCurrentBranch(repoDir)),
    packageManager: await detectPackageManager(repoDir, options.packageManager),
    useLiteralPackageNames: true,
    ...(await readCatalogs(repoDir)),
  };

  if (options.includeConfig === true) {
    try {
      const config = JSON.parse(
        await readFile(path.join(repoDir, '.versionflow/config.json'), 'utf-8'),
      ) as {
        releaseFlows: FixtureSpec['flows'];
        changePresets?: FixtureSpec['changePresets'];
      };

      spec.flows = config.releaseFlows;
      if (config.changePresets) {
        spec.changePresets = config.changePresets;
      }
    } catch {
      // No config to carry over — the user runs `init` in the playground.
    }
  }

  return spec;
}
