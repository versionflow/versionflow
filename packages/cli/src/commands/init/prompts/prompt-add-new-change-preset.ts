import type {
  ChangePreset,
  VersionBumpType,
  VersionflowConfig,
} from '@versionflow/config';
import { confirm, input, select } from '@inquirer/prompts';

import { VERSION_BUMP_TYPES } from '../../../shared/constants/version-bump-types.js';
import { promptObjectKey } from '../../../prompts/prompt-object-key.js';

export async function promptAddNewChangePreset(
  configState: VersionflowConfig,
): Promise<void> {
  const name = await promptPresetName(
    Object.keys(configState.changePresets || {}),
  );

  const description = await promptPresetDescription();
  const includeInChangelog = await promptIncludeInChangelog();

  // An excluded preset produces no release, so it carries neither a bump type
  // nor a changelog category label.
  let preset: ChangePreset;
  if (includeInChangelog) {
    const bumpType = await promptPresetBumpType();
    const changelogCategoryLabel = await promptChangelogCategoryLabel();
    preset = { description, bumpType, changelogCategoryLabel };
  } else {
    preset = { description, excludeFromChangelog: true };
  }

  if (!configState.changePresets) {
    configState.changePresets = {};
  }

  configState.changePresets[name] = preset;
}

async function promptPresetName(existingNames: string[]): Promise<string> {
  return promptObjectKey({
    message: 'Enter preset name',
    validate: (value) => {
      if (value === '__proto__') {
        return '"__proto__" is a reserved name and cannot be used for change preset name';
      }

      if (existingNames.includes(value)) {
        return 'Change preset with this name already exists';
      }

      return true;
    },
  });
}

async function promptPresetDescription(): Promise<string> {
  return input({
    message:
      'Enter description of the change preset. It will be displayed as a hint when creating new changesets.',
    required: true,
  });
}

async function promptPresetBumpType(): Promise<VersionBumpType> {
  return select<VersionBumpType>({
    message: 'Select the type of version bump for this preset',
    choices: [...VERSION_BUMP_TYPES],
  });
}

async function promptIncludeInChangelog(): Promise<boolean> {
  return confirm({
    message: 'Include messages from these changesets in CHANGELOG.md?',
    default: true,
  });
}

async function promptChangelogCategoryLabel(): Promise<string> {
  return input({
    message: 'Enter category label to use in CHANGELOG.md',
    required: true,
  });
}
