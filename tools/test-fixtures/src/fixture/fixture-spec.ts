import type { FlowState, VersionflowConfig } from '@versionflow/config';

import type { PackageManagerName } from './package-manager-profiles.js';

/**
 * Flow configuration, typed against the config package's own schema output so
 * a schema change breaks fixture compilation rather than producing a config the
 * CLI rejects at runtime. Package names inside it are short names; the builder
 * scopes them on the way to disk.
 */
export type FixtureFlows = VersionflowConfig['releaseFlows'];

export type FixturePackage = {
  version: string;
  /**
   * Repo-root-relative directory for this package, e.g. `apps/web`. Defaults
   * to `packages/<name>`, with slashes in a scoped name flattened to `__`.
   */
  dir?: string;
  private?: boolean;
  deps?: Record<string, string>;
  devDeps?: Record<string, string>;
  peerDeps?: Record<string, string>;
  optionalDeps?: Record<string, string>;
  /** Written verbatim as CHANGELOG.md before the CLI runs. */
  changelog?: string;
  /**
   * Registry this package publishes to
   */
  publishRegistry?: string;
};

export type FixtureChangeset = {
  packages: string[];
  bumpType?: 'patch' | 'minor' | 'major';
  changelogCategoryLabel?: string;
  excludeFromChangelog?: boolean;
  body?: string;
};

export type FixtureSpec = {
  packages: Record<string, FixturePackage>;
  /** Omit to materialize a monorepo with no `.versionflow/` directory at all. */
  flows?: FixtureFlows;
  /** Keyed by flow name. Files are named `a.md`, `b.md`, … in array order. */
  changesets?: Record<string, FixtureChangeset[]>;
  /** Keyed by flow name. Written to `.versionflow/<flow>/state.json`. */
  flowStates?: Record<string, FlowState>;
  changePresets?: VersionflowConfig['changePresets'];
  /** Written verbatim into `config.json`'s `snapshot` section. */
  snapshot?: VersionflowConfig['snapshot'];
  /** pnpm's default catalog, behind `catalog:` specifiers. */
  catalog?: Record<string, string>;
  /** pnpm's named catalogs, behind `catalog:<name>` specifiers. */
  catalogs?: Record<string, Record<string, string>>;
  branch: string;
  /**
   * Extra `.gitignore` entries, on top of the ones for what the fixture
   * builder itself generates.
   */
  gitignore?: string[];
  packageManager?: PackageManagerName;
  /**
   * Registry URL for the fixture's `.npmrc`. Omit for non-publish fixtures —
   * they get one pointing at a registry that refuses connections, so no
   * fixture can ever reach the real npmjs.org.
   */
  registryUrl?: string;
  /**
   * Use package names exactly as given, instead of putting them under the
   * fixture's generated scope.
   */
  useLiteralPackageNames?: boolean;
};
