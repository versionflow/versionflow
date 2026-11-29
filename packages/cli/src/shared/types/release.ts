import type { FlowState, VersionBumpType } from '@versionflow/config';

import type { Changeset } from './changeset.js';
import type { DependencyType } from './packages-state.js';

type BumpIntent = {
  bumpType: VersionBumpType;
  // Only messages from changesets
  messagesPerCategory: Record<string, string[]>;
};

/**
 * A released package's final bump type and every reason it releases for.
 */
type PackageBump = {
  bumpType: VersionBumpType;
  reasons: ReleaseReason[];
};

/**
 * Key is the flow name
 */
export type ChangesetReleasePlan = Record<
  string,
  { prereleaseTag?: string; releaseStage: string; changesets: Changeset[] }
>;

export type PackageReleaseInfo = {
  oldVersion: string;
  newVersion: string;
  pkgJsonAbsolutePath: string;
  changelogAbsolutePath: string;
  releaseMessagesPerCategory: Record<string, string[]>;
};

export type VersionSpecifiersUpdateInfo = {
  oldVersionSpecifier: string;
  newVersionSpecifier: string;
  dependencyType: DependencyType;
  dependencyName: string;
};

export type ReleasePlan = {
  packagesToRelease: Record<string, PackageReleaseInfo>;
  versionSpecifiersToUpdate: Record<string, VersionSpecifiersUpdateInfo[]>;
  changesetPathsToRemove: string[];
  updatedFlowStates: Record<string, FlowState>;
};

/**
 * Absolute paths of the files `executeReleasePlan` touched, by stage.
 */
export type AppliedReleaseFiles = {
  packageJsonFiles: string[];
  flowStateFiles: string[];
  changelogFiles: string[];
  removedChangesetFiles: string[];
};

/** Keyed by package name. */
export type BumpIntents = Record<string, BumpIntent>;

/** Why a package is part of a release, in the fixed order they are reported in. */
export type ReleaseReason = 'changeset' | 'dependency' | 'sameVersion';

/** Keyed by package name. */
export type PackageBumps = Record<string, PackageBump>;

/**
 * keyed by package name
 */
export type PackageFlowMap = Record<string, { prereleaseTag?: string }>;
