import type {
  ChangePreset,
  VersionBumpType,
  VersionflowConfig,
} from '@versionflow/config';

import { CHANGESET_OPTION } from './changeset-option.js';
import type { ChangesetAnswers } from './changeset-answers.js';
import type { ChangesetFlags } from './changeset-flags.js';
import { VERSION_BUMP_TYPES } from '../../shared/constants/version-bump-types.js';
import { getChangeDetailsFromPreset } from '../../domain/changesets/index.js';
import { getSelectedPackageProblem } from '../../domain/flows/index.js';

/**
 * Outcome of validating `changeset` flags: either the answers they settle, or
 * every problem found, each naming the flag at fault.
 */
type ResolvedChangesetFlags =
  | { answers: ChangesetAnswers }
  | { problems: string[] };

/**
 * Validates the flags given to `changeset` and turns them into answers to its
 * questions. Returns the answers, or every problem found with the flags.
 */
export function resolveChangesetFlags(
  flags: ChangesetFlags,
  config: VersionflowConfig,
  workspacePackageNames: string[],
): ResolvedChangesetFlags {
  const problems: string[] = [];
  const answers: ChangesetAnswers = {};

  if (flags.packages !== undefined) {
    // `--packages "a, b,"` is a natural thing to type; the comma split leaves
    // the spaces and the trailing empty entry for us to clean up.
    const packages = Array.from(
      new Set(
        flags.packages.map((name) => name.trim()).filter((name) => name !== ''),
      ),
    );

    if (packages.length === 0) {
      problems.push(
        `${CHANGESET_OPTION.packages} must name at least one package`,
      );
    }

    const workspacePackages = new Set(workspacePackageNames);

    for (const packageName of packages) {
      // `writeChangesetFiles` writes a changeset once per flow, so a package
      // in no flow would be dropped without a word.
      const packageProblem = getSelectedPackageProblem({
        packageName,
        option: CHANGESET_OPTION.packages,
        workspacePackageNames: workspacePackages,
        config,
      });

      if (packageProblem !== undefined) {
        problems.push(packageProblem);
      }
    }

    answers.packages = packages;
  }

  if (flags.message !== undefined) {
    const message = flags.message.trim();

    if (message === '') {
      problems.push(`${CHANGESET_OPTION.message} must not be empty`);
    }

    answers.message = message;
  }

  const hasManualDetails =
    flags.bump !== undefined || flags.label !== undefined;
  const excludeFromChangelog = flags.excludeFromChangelog === true;

  if (
    flags.preset !== undefined &&
    (hasManualDetails || excludeFromChangelog)
  ) {
    problems.push(
      `${CHANGESET_OPTION.preset} cannot be combined with ${CHANGESET_OPTION.bump}, ${CHANGESET_OPTION.label} or ${CHANGESET_OPTION.excludeFromChangelog}`,
    );
  } else if (excludeFromChangelog && hasManualDetails) {
    problems.push(
      `${CHANGESET_OPTION.excludeFromChangelog} cannot be combined with ${CHANGESET_OPTION.bump} or ${CHANGESET_OPTION.label}`,
    );
  }

  let bumpType: VersionBumpType | undefined;

  if (flags.bump !== undefined) {
    bumpType = VERSION_BUMP_TYPES.find((type) => type === flags.bump);

    if (bumpType === undefined) {
      problems.push(
        `${CHANGESET_OPTION.bump} must be one of ${VERSION_BUMP_TYPES.map((type) => `"${type}"`).join(', ')}, got "${flags.bump}"`,
      );
    }
  }

  let changelogCategoryLabel: string | undefined;

  if (flags.label !== undefined) {
    changelogCategoryLabel = flags.label.trim();

    if (changelogCategoryLabel === '') {
      problems.push(`${CHANGESET_OPTION.label} must not be empty`);
    }
  }

  let preset: ChangePreset | undefined;

  if (flags.preset !== undefined) {
    // Own keys only: `toString` or `__proto__` must not resolve to inherited
    // properties of the presets object.
    preset =
      config.changePresets !== undefined &&
      Object.hasOwn(config.changePresets, flags.preset)
        ? config.changePresets[flags.preset]
        : undefined;

    if (preset === undefined) {
      problems.push(
        `Change preset "${flags.preset}" passed to ${CHANGESET_OPTION.preset} is not defined in VersionFlow config`,
      );
    }
  }

  if (problems.length > 0) {
    return { problems };
  }

  if (preset !== undefined) {
    answers.changeDetails = getChangeDetailsFromPreset(preset);
  } else if (excludeFromChangelog) {
    answers.changeDetails = { excludeFromChangelog: true };
  } else if (bumpType !== undefined && changelogCategoryLabel !== undefined) {
    answers.changeDetails = { bumpType, changelogCategoryLabel };
  } else if (bumpType !== undefined || changelogCategoryLabel !== undefined) {
    answers.partialChangeDetails = { bumpType, changelogCategoryLabel };
  }

  return { answers };
}
