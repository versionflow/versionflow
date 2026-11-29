import type {
  ChangePreset,
  VersionBumpType,
  VersionflowConfig,
} from '@versionflow/config';
import { Separator, input, select } from '@inquirer/prompts';

import type { ChangeDetails } from '../../../shared/types/change-details.js';
import type { ChangedPackages } from '../../../shared/types/changed-packages.js';
import type { ChangesetAnswers } from '../changeset-answers.js';
import type { UnsavedChangeset } from '../../../shared/types/changeset.js';
import { VERSION_BUMP_TYPES } from '../../../shared/constants/version-bump-types.js';
import { getChangeDetailsFromPreset } from '../../../domain/changesets/index.js';
import { promptSelectWorkspacePackages } from '../../../prompts/prompt-select-workspace-packages.js';
import { validateNotEmpty } from '../../../prompts/validate-not-empty.js';

const ENTER_LABEL_MANUALLY_CHOICE = 'ENTER_CHANGELOG_LABEL_MANUALLY';
const EXCLUDE_FROM_CHANGELOG_CHOICE = 'EXCLUDE_FROM_CHANGELOG_CHOICE';

type PromptedChangeDetails = {
  changeDetails: ChangeDetails;
  bumpTypeWasPrompted: boolean;
};

type PromptedChangeset = {
  changeset: UnsavedChangeset;
  /** Whether any question was put to the user. The final confirmation runs only if so. */
  askedAnyQuestion: boolean;
  /**
   * Whether the bump type came from a prompt — the bump question, or a preset
   * picked at the preset question. A bump given by flag is already intent.
   */
  bumpTypeWasPrompted: boolean;
};

type Falsy = undefined | null | false | '' | 0;

/**
 * Asks only the questions `answers` leaves open, in the usual order:
 * packages, preset, label, bump type, message.
 *
 * `changedPackages` is read only when `answers.packages` is undefined.
 */
export async function promptAddChangeset(
  answers: ChangesetAnswers,
  {
    config,
    changedPackages,
  }: {
    config: VersionflowConfig;
    changedPackages: ChangedPackages | undefined;
  },
): Promise<PromptedChangeset> {
  const packages =
    answers.packages ??
    (await promptSelectWorkspacePackages({
      message: 'Select packages to include in the changeset',
      config,
      changedPackages,
    }));

  const { changeDetails, bumpTypeWasPrompted } =
    answers.changeDetails === undefined
      ? await promptMissingChangeDetails(answers.partialChangeDetails, config)
      : { changeDetails: answers.changeDetails, bumpTypeWasPrompted: false };

  const message = answers.message ?? (await promptChangesetMessage());

  return {
    changeset: { message, packages, ...changeDetails },
    askedAnyQuestion:
      answers.packages === undefined ||
      answers.changeDetails === undefined ||
      answers.message === undefined,
    bumpTypeWasPrompted,
  };
}

async function promptMissingChangeDetails(
  partialChangeDetails: ChangesetAnswers['partialChangeDetails'],
  config: VersionflowConfig,
): Promise<PromptedChangeDetails> {
  // `--bump` or `--label` alone answers the preset question as "manual".
  if (partialChangeDetails !== undefined) {
    return promptRestOfManualChangeDetails(partialChangeDetails, config);
  }

  const selectedPreset: ChangePreset | undefined = config.changePresets
    ? await promptSelectChangePreset(config.changePresets)
    : undefined;

  if (selectedPreset) {
    const changeDetails = getChangeDetailsFromPreset(selectedPreset);

    return { changeDetails, bumpTypeWasPrompted: 'bumpType' in changeDetails };
  }

  return promptChangeDetails(config);
}

async function promptRestOfManualChangeDetails(
  {
    bumpType,
    changelogCategoryLabel,
  }: NonNullable<ChangesetAnswers['partialChangeDetails']>,
  config: VersionflowConfig,
): Promise<PromptedChangeDetails> {
  // A bump was given, so "exclude from changelog" would contradict it.
  const label =
    changelogCategoryLabel ??
    (await promptChangelogCategoryLabel({ config, allowExclude: false }));

  return {
    changeDetails: {
      bumpType: bumpType ?? (await promptBumpType()),
      changelogCategoryLabel: label,
    },
    bumpTypeWasPrompted: bumpType === undefined,
  };
}

// Asks for the changelog category first, then for the bump type. When the
// change is excluded from the changelog, the bump type is not asked.
async function promptChangeDetails(
  config: VersionflowConfig,
): Promise<PromptedChangeDetails> {
  const changelogCategoryLabel = await promptChangelogCategoryLabel({
    config,
    allowExclude: true,
  });

  if (changelogCategoryLabel === undefined) {
    return {
      changeDetails: { excludeFromChangelog: true },
      bumpTypeWasPrompted: false,
    };
  }

  return {
    changeDetails: { bumpType: await promptBumpType(), changelogCategoryLabel },
    bumpTypeWasPrompted: true,
  };
}

async function promptChangesetMessage(): Promise<string> {
  const message = await input({
    message: 'Enter a short description of the change: ',
    required: true,
    validate: validateNotEmpty,
  });

  return message.trim();
}

async function promptBumpType(): Promise<VersionBumpType> {
  return select<VersionBumpType>({
    message: 'Select the type of version bump for this changeset',
    choices: [...VERSION_BUMP_TYPES],
  });
}

/**
 * Returns the selected label, or undefined when the user chose to exclude the
 * change from the changelog — offered only when `allowExclude` is true.
 */
function promptChangelogCategoryLabel(options: {
  config: VersionflowConfig;
  allowExclude: true;
}): Promise<string | undefined>;
function promptChangelogCategoryLabel(options: {
  config: VersionflowConfig;
  allowExclude: false;
}): Promise<string>;
async function promptChangelogCategoryLabel({
  config,
  allowExclude,
}: {
  config: VersionflowConfig;
  allowExclude: boolean;
}): Promise<string | undefined> {
  const labelsFromPresets = new Set(
    Object.values(config.changePresets || {})
      .map((preset) => preset.changelogCategoryLabel)
      .filter(isTruthy),
  );

  const selectedLabel = await select({
    message: 'Select changelog category label',
    loop: false,
    choices: [
      ...Array.from(labelsFromPresets),
      ...(labelsFromPresets.size > 0 ? [new Separator()] : []),
      {
        name: 'Enter label manually',
        value: ENTER_LABEL_MANUALLY_CHOICE,
      },
      ...(allowExclude
        ? [
            {
              name: 'Exclude from changelog (no version bump, nothing added to CHANGELOG.md)',
              value: EXCLUDE_FROM_CHANGELOG_CHOICE,
            },
          ]
        : []),
    ],
  });

  if (selectedLabel === EXCLUDE_FROM_CHANGELOG_CHOICE) {
    return undefined;
  }

  if (selectedLabel !== ENTER_LABEL_MANUALLY_CHOICE) {
    return selectedLabel;
  }

  const label = await input({
    message: 'Enter changelog category label: ',
    required: true,
    validate: validateNotEmpty,
    transformer: (value, { isFinal }) => {
      if (!isFinal) {
        return value;
      }

      return value.trim();
    },
  });

  return label.trim();
}

async function promptSelectChangePreset(
  presets: Record<string, ChangePreset>,
): Promise<ChangePreset | undefined> {
  if (Object.keys(presets).length === 0) {
    return;
  }

  const answer = await select({
    message: 'Select a change preset or continue with manual input',
    loop: false,
    choices: [
      ...Object.entries(presets).map(([name, config]) => ({
        name,
        value: name,
        description: config.description,
      })),
      new Separator(),
      {
        name: 'Continue with manual selection',
        description: 'Manually select version bump types for each package',
        value: undefined,
      },
    ],
  });

  if (!answer) {
    return;
  }

  return presets[answer];
}

function isTruthy<Truthy>(value: Truthy | Falsy): value is Truthy {
  return !!value;
}
