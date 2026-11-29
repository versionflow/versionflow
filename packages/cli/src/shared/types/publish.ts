import type { GitTagResult } from './git-tags.js';

/** One version of a package, and the flow that releases it. */
export type FlowPackageVersion = {
  flow: string;
  name: string;
  version: string;
};

export type PublishPlan = {
  packagesToPublish: {
    flow: string;
    name: string;
    absoluteDirPath: string;
    version: string;
    tag: string;
    registryUrl: string;
  }[];
  alreadyPublished: FlowPackageVersion[];
  /**
   * Names of packages in `packagesToPublish` that the registry has never
   * seen. Absent when the registry was not asked.
   */
  neverPublished?: string[];
};

/**
 * A package `publish` would release under `latest` at a version lower than the
 * one `latest` points to on the registry.
 */
export type LatestTagRegression = FlowPackageVersion & {
  registryLatest: string;
};

/**
 * Why a publish plan could not be built: the packages depend on each other
 * in a cycle that closes at `packageName`, or publishing would move `latest`
 * backwards for the packages in `regressions`.
 */
export type PublishPlanProblem =
  | { kind: 'dependency-cycle'; packageName: string }
  | { kind: 'latest-tag-regression'; regressions: LatestTagRegression[] };

export type PublishResults = {
  published: (FlowPackageVersion & { tag: string })[];
  failed: (FlowPackageVersion & { error: string })[];
  skipped: FlowPackageVersion[];
};

/**
 * Where a publish run ended once it had a plan. `results` is absent when
 * nothing was executed: a dry run, a cancelled run, or nothing to publish.
 */
export type PublishRun = {
  branch: string;
  plan: PublishPlan;
  cancelled: boolean;
  results?: PublishResults;
  /**
   * The local git tags of the run. Present for every `publish` run that
   * reaches a plan, absent for `publish-snapshot`, which never tags.
   */
  gitTags?: GitTagResult[];
};

/** Forces a publish onto one registry, ignoring what the project's npmrc says. */
export type RegistryOverride = { url: string; scope: string | undefined };

/**
 * What the registry knows about a package: every published version and where
 * each dist-tag points. An unpublished package has neither.
 */
export type PublishedPackageInfo = {
  versions: string[];
  distTags: Record<string, string>;
};

export type PackageManagerAdapter = {
  name: 'npm' | 'pnpm' | 'yarn';
  /**
   * One registry round-trip for both versions and dist-tags. With
   * `registryOverride`, asks that registry instead of the configured one.
   */
  getPublishedPackageInfo(
    pkgName: string,
    registryOverride?: RegistryOverride,
  ): Promise<PublishedPackageInfo>;
  /**
   * With `options.abortSignal`, an abort stops the package manager and the
   * promise settles only once it has exited (see `runCommand`).
   */
  publish(
    pkgDir: string,
    tag: string,
    registryOverride?: RegistryOverride,
    options?: { abortSignal?: AbortSignal },
  ): Promise<void>;
  getConfiguredRegistryUrl(scope: string | undefined): Promise<string>;
};
