import type { VersionflowConfig } from '@versionflow/config';
import {
  getConfigAbsolutePath,
  getSnapshotTagProblem,
} from '@versionflow/config';

import { PUBLISH_SNAPSHOT_OPTION } from './publish-snapshot-option.js';
import type { PackagesState } from '../../shared/types/packages-state.js';
import type { PublishSnapshotFlags } from './publish-snapshot-flags.js';
import { REQUIRED_WHEN_NOT_INTERACTIVE } from '../../shared/constants/required-when-not-interactive.js';
import { getSelectedPackageProblem } from '../../domain/flows/index.js';
import {
  filePath,
  registryUrl as formatRegistryUrl,
  jsonPath,
  pkgName,
} from '../../domain/formatting/index.js';
import { normalizeRegistryUrl } from '../../domain/publish-plan/index.js';

/** The dist-tag snapshots are published under unless a flag or config says otherwise. */
const DEFAULT_SNAPSHOT_TAG = 'snapshot';

type PublishSnapshotOptions = {
  /** `undefined` means the person is asked to pick the packages. */
  packages: string[] | undefined;
  registryUrl: string;
  tag: string;
};

type ResolvedPublishSnapshotFlags =
  | { options: PublishSnapshotOptions }
  | { problems: string[] };

/**
 * Validates the flags given to `publish-snapshot` against the config and the
 * workspace. Returns what the flags settle, or every problem found with them;
 * a problem shows the config path relative to `workspaceRoot`.
 */
export function resolvePublishSnapshotFlags(input: {
  flags: PublishSnapshotFlags;
  config: VersionflowConfig;
  packagesState: PackagesState;
  interactive: boolean;
  workspaceRoot: string;
}): ResolvedPublishSnapshotFlags {
  const { flags, config, packagesState, interactive, workspaceRoot } = input;
  const problems: string[] = [];

  const workspacePackageNames = new Set(Object.keys(packagesState));
  const isPrivate = (name: string) =>
    packagesState[name]?.packageJson.private === true;

  let packages: string[] | undefined;

  if (flags.packages !== undefined) {
    // `--packages "a, b,"` is a natural thing to type; the comma split leaves
    // the spaces and the trailing empty entry for us to clean up.
    packages = Array.from(
      new Set(
        flags.packages.map((name) => name.trim()).filter((name) => name !== ''),
      ),
    );

    if (packages.length === 0) {
      problems.push(
        `${PUBLISH_SNAPSHOT_OPTION.packages} must name at least one package`,
      );
    }

    for (const packageName of packages) {
      const packageProblem = getSelectedPackageProblem({
        packageName,
        option: PUBLISH_SNAPSHOT_OPTION.packages,
        workspacePackageNames,
        config,
      });

      if (packageProblem !== undefined) {
        problems.push(packageProblem);
      } else if (isPrivate(packageName)) {
        problems.push(
          `Package "${pkgName(packageName)}" passed to ${PUBLISH_SNAPSHOT_OPTION.packages} is private and is never published`,
        );
      }
    }
  } else if (!interactive) {
    problems.push(
      `${PUBLISH_SNAPSHOT_OPTION.packages} ${REQUIRED_WHEN_NOT_INTERACTIVE}`,
    );
  }

  if (!interactive && flags.yes !== true && flags.dryRun !== true) {
    problems.push(
      `${PUBLISH_SNAPSHOT_OPTION.yes} ${REQUIRED_WHEN_NOT_INTERACTIVE}`,
    );
  }

  const registryUrl = flags.registry ?? config.snapshot?.registry;
  if (registryUrl === undefined) {
    problems.push(
      `A snapshot registry is required: pass ${PUBLISH_SNAPSHOT_OPTION.registry} or set "${jsonPath('snapshot.registry')}" in ${filePath(getConfigAbsolutePath(workspaceRoot), workspaceRoot)}`,
    );
  } else if (
    !URL.canParse(registryUrl) ||
    !['http:', 'https:'].includes(new URL(registryUrl).protocol)
  ) {
    problems.push(
      `${PUBLISH_SNAPSHOT_OPTION.registry} must be a URL, got "${formatRegistryUrl(registryUrl)}"`,
    );
  }

  const tag = flags.tag?.trim() ?? config.snapshot?.tag ?? DEFAULT_SNAPSHOT_TAG;
  if (tag === '') {
    problems.push(`${PUBLISH_SNAPSHOT_OPTION.tag} must not be empty`);
  } else {
    const tagProblem = getSnapshotTagProblem(tag);

    if (tagProblem !== undefined) {
      problems.push(
        `${PUBLISH_SNAPSHOT_OPTION.tag} ${tagProblem.charAt(0).toLowerCase()}${tagProblem.slice(1)}`,
      );
    }
  }

  if (problems.length > 0 || registryUrl === undefined) {
    return { problems };
  }

  return {
    options: {
      packages,
      registryUrl: normalizeRegistryUrl(registryUrl),
      tag,
    },
  };
}
