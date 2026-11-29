import { mkdir, mkdtemp, symlink, writeFile } from 'node:fs/promises';

import type { FixtureChangeset, FixtureSpec } from './fixture-spec.js';
import { packageManagerProfiles } from './package-manager-profiles.js';

import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { runGit } from './run-git.js';
import yaml from 'js-yaml';

export type BuiltFixture = {
  dir: string;
  /** The `@vf-xxxxxxxx` scope every package in this fixture is published under. */
  scope: string;
  packageName(shortName: string): string;
  /** Absolute path to a package's directory, wherever the spec placed it. */
  packageDir(shortName: string): string;
};

/**
 * A registry that is guaranteed not to answer. Port 1 is privileged and never
 * bound, so a connection is refused immediately rather than hanging.
 */
export const UNREACHABLE_REGISTRY_URL = 'http://127.0.0.1:1/';

/** The distinct `@scope` prefixes among a set of package names. */
function scopesOf(packageNames: string[]): string[] {
  const scopes = new Set<string>();

  for (const name of packageNames) {
    if (name.startsWith('@') && name.includes('/')) {
      scopes.add(name.slice(0, name.indexOf('/')));
    }
  }

  return [...scopes].sort();
}

/** `a.md`, `b.md`, … — deterministic, so tests can assert on a specific file. */
function changesetFileName(index: number): string {
  return `${String.fromCharCode('a'.charCodeAt(0) + index)}.md`;
}

function writeJson(filePath: string, value: unknown): Promise<void> {
  return writeFile(filePath, JSON.stringify(value, null, 2) + '\n', 'utf-8');
}

/** Throws when `record` has a key that is not one of `validFlowNames`. */
function assertKeysAreKnownFlows(
  record: Record<string, unknown> | undefined,
  recordName: string,
  validFlowNames: string[],
): void {
  if (!record) {
    return;
  }

  const validFlowNamesSet = new Set(validFlowNames);
  const unknownKeys = Object.keys(record).filter(
    (key) => !validFlowNamesSet.has(key),
  );

  if (unknownKeys.length > 0) {
    throw new Error(
      `Fixture spec's "${recordName}" references unknown flow(s): ${unknownKeys.join(', ')}. ` +
        `Valid flow names are: ${validFlowNames.length > 0 ? validFlowNames.join(', ') : '(none — "flows" is empty or omitted)'}.`,
    );
  }
}

/**
 * Where each package goes, relative to the fixture root.
 *
 * The default is `packages/<name>`. A `shortName` may itself be a scoped
 * package name (e.g. `@versionflow/cli`) under `useLiteralPackageNames`, and a
 * literal `packages/@scope/name` nesting sits two directories deep, which the
 * `packages/*` workspace glob does not reach — so slashes are flattened to
 * `__`. That flattening is not injective (`@foo/bar__baz` and `@foo__bar/baz`
 * both give `@foo__bar__baz`), and an explicit `dir` can collide just as
 * easily, so every resolved directory is checked for a clash rather than one
 * package silently overwriting another's files.
 */
function resolvePackageDirs(
  packages: FixtureSpec['packages'],
): Map<string, string> {
  const relativeDirs = new Map<string, string>();
  const owners = new Map<string, string>();

  for (const [shortName, pkg] of Object.entries(packages)) {
    const relativeDir =
      pkg.dir === undefined
        ? path.posix.join('packages', shortName.replaceAll('/', '__'))
        : assertUsableDir(pkg.dir, shortName);

    const owner = owners.get(relativeDir);

    if (owner !== undefined) {
      throw new Error(
        `Fixture packages "${owner}" and "${shortName}" both resolve to the directory "${relativeDir}" — give one of them a distinct \`dir\`.`,
      );
    }

    owners.set(relativeDir, shortName);
    relativeDirs.set(shortName, relativeDir);
  }

  return relativeDirs;
}

function assertUsableDir(rawDir: string, shortName: string): string {
  const relativeDir = path.posix.normalize(rawDir.split(path.sep).join('/'));

  if (path.isAbsolute(rawDir) || relativeDir.startsWith('..')) {
    throw new Error(
      `Fixture package "${shortName}" has dir "${rawDir}", which escapes the fixture root. Use a path relative to it, like "apps/web".`,
    );
  }

  if (relativeDir === '.' || relativeDir === '') {
    throw new Error(
      `Fixture package "${shortName}" has dir "${rawDir}", which is the fixture root itself — that is where the workspace root manifest lives.`,
    );
  }

  return relativeDir;
}

/**
 * Workspace globs covering exactly the directories the packages landed in.
 * A package's parent directory becomes `<parent>/*`, so the common
 * `packages/<name>` layout yields the familiar `packages/*` and a derived
 * `apps/web` + `packages/ui` layout yields both `apps/*` and `packages/*`.
 * A package sitting directly at the root is listed by its own path, which
 * pnpm, npm, and `@manypkg/get-packages` all accept alongside globs.
 */
function workspaceGlobsFor(relativeDirs: string[]): string[] {
  const globs = new Set<string>();

  for (const relativeDir of relativeDirs) {
    const parent = path.posix.dirname(relativeDir);
    globs.add(parent === '.' ? relativeDir : `${parent}/*`);
  }

  return [...globs].sort();
}

const DEPENDENCY_FIELDS = [
  'deps',
  'devDeps',
  'peerDeps',
  'optionalDeps',
] as const;

/**
 * Link every package a fixture package depends on into its `node_modules`.
 *
 * `pnpm publish` resolves a `workspace:` specifier by reading the version of
 * the *installed* dependency, and fails with
 * ERR_PNPM_CANNOT_RESOLVE_WORKSPACE_PROTOCOL when it isn't there. A fixture is
 * never installed — it has no third-party packages and no lockfile — but a
 * plain symlink to the sibling package is all pnpm needs, so the internal
 * graph is linked by hand. That keeps `--from` fixtures publishable while
 * their manifests keep saying `workspace:*`, which is what the version
 * command's dependent-bump rule reads.
 */
async function linkWorkspacePackages(
  spec: FixtureSpec,
  packageName: (shortName: string) => string,
  packageDir: (shortName: string) => string,
): Promise<void> {
  for (const [shortName, pkg] of Object.entries(spec.packages)) {
    const nodeModules = path.join(packageDir(shortName), 'node_modules');
    // A package may list the same dependency in more than one field, and
    // symlinking over an existing link throws EEXIST.
    const linked = new Set<string>();

    for (const field of DEPENDENCY_FIELDS) {
      for (const dependencyShortName of Object.keys(pkg[field] ?? {})) {
        if (!(dependencyShortName in spec.packages)) {
          continue;
        }

        if (linked.has(dependencyShortName)) {
          continue;
        }

        linked.add(dependencyShortName);

        const linkPath = path.join(
          nodeModules,
          packageName(dependencyShortName),
        );

        await mkdir(path.dirname(linkPath), { recursive: true });
        await symlink(
          path.relative(
            path.dirname(linkPath),
            packageDir(dependencyShortName),
          ),
          linkPath,
          'dir',
        );
      }
    }
  }
}

/**
 * Materializes the monorepo `spec` describes, as a git repository on
 * `spec.branch` with everything committed, in `options.dir` or a new
 * temporary directory. Returns the directory, the scope the packages were
 * given and how to resolve a package's name and directory.
 *
 * Throws when `flowStates` or `changesets` name a flow the spec does not
 * have, or when a `catalog:` specifier has no catalog entry.
 */
export async function buildFixture(
  spec: FixtureSpec,
  options: { dir?: string } = {},
): Promise<BuiltFixture> {
  const validFlowNames = spec.flows ? Object.keys(spec.flows) : [];
  assertKeysAreKnownFlows(spec.flowStates, 'flowStates', validFlowNames);
  assertKeysAreKnownFlows(spec.changesets, 'changesets', validFlowNames);

  const dir = options.dir ?? (await mkdtemp(path.join(os.tmpdir(), 'vf-e2e-')));
  const scope = `@vf-${randomUUID().slice(0, 8)}`;
  const packageName = (shortName: string) =>
    spec.useLiteralPackageNames === true ? shortName : `${scope}/${shortName}`;

  const profile = packageManagerProfiles[spec.packageManager ?? 'pnpm'];

  await mkdir(dir, { recursive: true });

  const resolveSpecifier = (
    dependencyName: string,
    specifier: string,
  ): string => {
    if (!specifier.startsWith('catalog:')) {
      return specifier;
    }

    const catalogName = specifier.slice('catalog:'.length);
    const catalog =
      catalogName === '' || catalogName === 'default'
        ? spec.catalog
        : spec.catalogs?.[catalogName];
    const range = catalog?.[dependencyName];

    // Left unresolved, this surfaces much later as pnpm's
    // ERR_PNPM_CATALOG_ENTRY_NOT_FOUND_FOR_SPEC at publish time, pointing at
    // the fixture rather than at the spec that produced it.
    if (range === undefined) {
      throw new Error(
        `Fixture dependency "${dependencyName}": "${specifier}" has no matching catalog entry. ` +
          `Add it to the spec's ${catalogName === '' || catalogName === 'default' ? '`catalog`' : `\`catalogs.${catalogName}\``}.`,
      );
    }

    // A manager that understands catalogs keeps the specifier and resolves it
    // itself from the workspace root, which is what the scanned repo looks
    // like. Anything else gets the range inlined.
    return profile.supportsCatalogs ? specifier : range;
  };

  const scopeDeps = (
    deps: Record<string, string> | undefined,
  ): Record<string, string> | undefined => {
    if (!deps) {
      return undefined;
    }

    return Object.fromEntries(
      Object.entries(deps).map(([name, range]) => [
        packageName(name),
        resolveSpecifier(name, range),
      ]),
    );
  };

  const packageRelativeDirs = resolvePackageDirs(spec.packages);
  const packageDir = (shortName: string): string => {
    const relativeDir = packageRelativeDirs.get(shortName);

    if (relativeDir === undefined) {
      throw new Error(`Fixture has no package named "${shortName}".`);
    }

    return path.join(dir, relativeDir);
  };

  await profile.writeWorkspaceRoot(dir, {
    workspaceGlobs: workspaceGlobsFor([...packageRelativeDirs.values()]),
    // Only written for a manager that understands them. For one that doesn't,
    // `resolveSpecifier` inlines the ranges instead, so the fixture is
    // publishable either way.
    ...(profile.supportsCatalogs
      ? { catalog: spec.catalog, catalogs: spec.catalogs }
      : {}),
  });

  // Always written, even for fixtures that will never publish. Without an
  // `.npmrc` a fixture inherits whatever registry the machine is configured
  // for — in practice npmjs.org — so `publish` would query, and could push
  // to, the real registry under the real package names a `--from` fixture
  // copies. Port 1 is privileged and never bound, so the default is a
  // registry that refuses connections immediately.
  await profile.writeRegistryConfig(
    dir,
    spec.registryUrl ?? UNREACHABLE_REGISTRY_URL,
    scopesOf(Object.keys(spec.packages).map(packageName)),
  );

  for (const [shortName, pkg] of Object.entries(spec.packages)) {
    const pkgDir = packageDir(shortName);
    await mkdir(pkgDir, { recursive: true });

    await writeJson(path.join(pkgDir, 'package.json'), {
      name: packageName(shortName),
      version: pkg.version,
      ...(pkg.private === true ? { private: true } : {}),
      ...(pkg.deps ? { dependencies: scopeDeps(pkg.deps) } : {}),
      ...(pkg.devDeps ? { devDependencies: scopeDeps(pkg.devDeps) } : {}),
      ...(pkg.peerDeps ? { peerDependencies: scopeDeps(pkg.peerDeps) } : {}),
      ...(pkg.optionalDeps
        ? { optionalDependencies: scopeDeps(pkg.optionalDeps) }
        : {}),
      publishConfig: {
        access: 'public',
        ...(pkg.publishRegistry === undefined
          ? {}
          : { registry: pkg.publishRegistry }),
      },
    });

    if (pkg.changelog !== undefined) {
      await writeFile(
        path.join(pkgDir, 'CHANGELOG.md'),
        pkg.changelog,
        'utf-8',
      );
    }
  }

  await linkWorkspacePackages(spec, packageName, packageDir);

  // Written before `git add -A` below, and load-bearing there rather than
  // merely tidy: anything generated that isn't ignored gets swept into the
  // fixture's commit. `node_modules` holds the workspace links; `.npm-cache`
  // is where the fixture's own `.npmrc` points npm's cache, so it fills with
  // registry blobs the moment anything publishes. Rebuilding over an existing
  // fixture (the playground's `--keep`) then commits all of it.
  await writeFile(
    path.join(dir, '.gitignore'),
    [
      'node_modules',
      '.npm-cache',
      ...(profile.gitignore ?? []),
      ...(spec.gitignore ?? []),
      '',
    ].join('\n'),
    'utf-8',
  );

  if (spec.flows) {
    const configDir = path.join(dir, '.versionflow');
    await mkdir(configDir, { recursive: true });

    const releaseFlows = Object.fromEntries(
      Object.entries(spec.flows).map(([flowName, flow]) => [
        flowName,
        {
          ...flow,
          include: flow.include.map(packageName),
          ...(flow.sameVersionPackages
            ? {
                sameVersionPackages: flow.sameVersionPackages.map((batch) =>
                  batch.map(packageName),
                ),
              }
            : {}),
        },
      ]),
    );

    await writeJson(path.join(configDir, 'config.json'), {
      releaseFlows,
      ...(spec.changePresets ? { changePresets: spec.changePresets } : {}),
      ...(spec.snapshot ? { snapshot: spec.snapshot } : {}),
    });

    for (const flowName of Object.keys(spec.flows)) {
      const flowState = spec.flowStates?.[flowName];
      const changesets: FixtureChangeset[] = spec.changesets?.[flowName] ?? [];

      // Only flows with something to store get a directory. `init` writes
      // config.json and nothing else, so a freshly initialized repo has no
      // per-flow directories at all — creating them unconditionally here
      // would hide every bug that only shows up when one is missing.
      if (!flowState && changesets.length === 0) {
        continue;
      }

      const flowDir = path.join(configDir, flowName);
      await mkdir(flowDir, { recursive: true });

      if (flowState) {
        await writeJson(path.join(flowDir, 'state.json'), flowState);
      }

      for (const [index, changeset] of changesets.entries()) {
        const frontMatter = yaml.dump({
          bumpType: changeset.bumpType,
          changelogCategoryLabel: changeset.changelogCategoryLabel,
          excludeFromChangelog: changeset.excludeFromChangelog,
          packages: changeset.packages.map(packageName),
        });

        await writeFile(
          path.join(flowDir, changesetFileName(index)),
          `---\n${frontMatter}---\n\n${changeset.body ?? 'a change'}\n`,
          'utf-8',
        );
      }
    }
  }

  await profile.finalize?.(dir);

  await runGit(dir, ['init', '-b', spec.branch, '-q']);
  await runGit(dir, ['add', '-A']);
  await runGit(dir, ['commit', '-q', '--no-verify', '-m', 'fixture']);

  return { dir, scope, packageName, packageDir };
}
