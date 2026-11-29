import type {
  PrereleaseStage,
  ReleaseFlow,
  VersionflowConfig,
} from '@versionflow/config';
import { confirm, input, select } from '@inquirer/prompts';

import type { PackagesState } from '../../../shared/types/packages-state.js';

import {
  getRemoteDefaultBranch,
  getSymbolicBranchName,
} from '../../../effects/git/index.js';
import { heading } from '../../../domain/formatting/index.js';
import { logger } from '../../../effects/terminal/index.js';
import { promptObjectKey } from '../../../prompts/prompt-object-key.js';
import { promptSelectPackages } from '../../../prompts/prompt-select-packages.js';
import { startNewConfigPrompt } from './utils/start-new-config-prompt.js';
import { validateReleaseFlowName } from './utils/validate-release-flow-name.js';

export async function promptAndAddNewReleaseFlow(
  configState: VersionflowConfig,
  packagesState: PackagesState,
): Promise<void> {
  startNewConfigPrompt();

  const type = await promptFlowType();

  const name = await promptFlowName(Object.keys(configState.releaseFlows));

  const include = await promptInclude(configState, packagesState);

  const stableReleaseBranch = await promptReleaseBranch(
    'Enter a branch from which stable versions will be released.',
    undefined,
    await getSuggestedReleaseBranch(),
  );

  const prereleaseStages =
    type === 'prerelease'
      ? await promptPrereleaseStages(stableReleaseBranch)
      : undefined;

  const sameVersionPackages = await promptSameVersionPackages(
    include,
    packagesState,
  );

  const finalReleaseFlow: ReleaseFlow =
    prereleaseStages === undefined
      ? {
          type: 'stable',
          include,
          releaseBranch: stableReleaseBranch,
          sameVersionPackages,
        }
      : {
          type: 'prerelease',
          include,
          stableReleaseBranch,
          prereleaseStages,
          sameVersionPackages,
        };

  configState.releaseFlows[name] = finalReleaseFlow;
}

async function promptSameVersionPackages(
  flowPackages: string[],
  packagesState: PackagesState,
): Promise<string[][]> {
  const sameVersionPackages: string[][] = [];
  const packagesInBatches = new Set<string>();

  let shouldAddBatch = await confirm({
    message:
      'Link packages to share the same version? When one of the linked packages gets a version bump, the other linked packages will be bumped to the same version.',
  });

  while (shouldAddBatch) {
    const availablePackages = flowPackages.filter(
      (packageName) => !packagesInBatches.has(packageName),
    );

    const selectedPackages = await promptSelectPackages({
      message: 'Select at least 2 packages that should share the same version',
      groups: [
        {
          key: 'packages',
          label: 'All packages',
          packages: availablePackages.map((packageName) => ({
            value: packageName,
            name: `${packageName}@${
              packagesState[packageName]?.packageJson.version || 'unknown'
            }`,
          })),
        },
      ],
      validate: (selections) => {
        const chosenPackages = Object.values(selections).flat();

        if (chosenPackages.length < 2) {
          return 'At least 2 packages need to be selected';
        }

        const packageVersions = new Set(
          chosenPackages.map(
            (packageName) =>
              packagesState[packageName]?.packageJson.version || 'unknown',
          ),
        );

        if (packageVersions.size > 1) {
          return 'Only packages that already have the same version can be linked';
        }

        return true;
      },
    });

    sameVersionPackages.push(selectedPackages);
    selectedPackages.forEach((packageName) =>
      packagesInBatches.add(packageName),
    );

    const allPackagesSelected =
      availablePackages.length === selectedPackages.length;

    shouldAddBatch = allPackagesSelected
      ? false
      : await confirm({
          message: 'Link more packages to share the same version?',
        });
  }

  return sameVersionPackages;
}

async function promptPrereleaseStages(
  stableReleaseBranch: string,
): Promise<Record<string, PrereleaseStage>> {
  const prereleaseStages: Record<string, PrereleaseStage> = {};

  logger.info(heading('Add at least one prerelease stage'));

  for (;;) {
    const stageName = await promptObjectKey({
      message: 'Enter prerelease stage name',
      validate: (value) => {
        if (value === 'stable') {
          return '"stable" is a reserved name and cannot be used for prerelease stage name';
        }

        if (value === '__proto__') {
          return '"__proto__" is a reserved name and cannot be used for prerelease stage name';
        }

        if (Object.keys(prereleaseStages).includes(value)) {
          return 'Prerelease stage with this name already exists';
        }
        return true;
      },
    });
    const npmTagName = await promptObjectKey({
      message: 'Enter NPM tag name',
    });

    const releaseBranch = await promptReleaseBranch(
      `Enter a name of the branch from which "${stageName}" versions will be released`,
      (value) => {
        const trimmedValue = value.trim();
        if (trimmedValue === stableReleaseBranch) {
          return 'This branch is already selected for stable releases. Please enter another branch name.';
        }

        const stageUsingProvidedBranch = Object.entries(prereleaseStages).find(
          (stageEntryTuple) =>
            stageEntryTuple[1].releaseBranch === trimmedValue,
        );

        if (stageUsingProvidedBranch) {
          return `This branch is already selected for "${stageUsingProvidedBranch[0]}" releases. Please enter another branch name.`;
        }

        return true;
      },
    );

    prereleaseStages[stageName] = { tag: npmTagName, releaseBranch };

    const shouldAddMore = await confirm({
      message: 'Add more prerelease stages?',
    });

    if (!shouldAddMore) {
      break;
    }
  }

  return prereleaseStages;
}

async function promptInclude(
  configState: VersionflowConfig,
  packagesState: PackagesState,
): Promise<string[]> {
  const packagesAlreadyInOtherFlows = new Set(
    Object.values(configState.releaseFlows).flatMap((flow) => flow.include),
  );

  const packagesAvailableToSelect = Object.keys(packagesState).filter(
    (packageName) => !packagesAlreadyInOtherFlows.has(packageName),
  );

  return promptSelectPackages({
    message: 'Select packages to include in the release flow',
    groups: [
      {
        key: 'packages',
        label: 'All packages',
        packages: packagesAvailableToSelect.map((packageName) => ({
          value: packageName,
        })),
      },
    ],
    validate: (selections) => {
      if (Object.values(selections).flat().length === 0) {
        return 'Release flow must include at least one package';
      }

      return true;
    },
  });
}

async function promptReleaseBranch(
  message: string,
  additionalValidator?: (value: string) => string | boolean,
  defaultBranch?: string,
): Promise<string> {
  return input({
    message,
    required: true,
    ...(defaultBranch !== undefined ? { default: defaultBranch } : {}),
    validate: (value) => {
      if (value.trim().length === 0) {
        return 'Branch name must not be empty';
      }

      if (additionalValidator) {
        return additionalValidator(value);
      }

      return true;
    },
    transformer: (input, { isFinal }) => {
      return isFinal ? input.trim() : input;
    },
  });
}

async function promptFlowType(): Promise<'stable' | 'prerelease'> {
  return select<'stable' | 'prerelease'>({
    message: 'Select release flow type',
    choices: [
      {
        name: 'Stable',
        description: 'For release flows that only have stable/latest releases',
        value: 'stable',
      },
      {
        name: 'Prerelease',
        description:
          'For release flows that have beta/next/nightly releases in addition to stable/latest releases.',
        value: 'prerelease',
      },
    ],
  });
}

async function promptFlowName(existingNames: string[]): Promise<string> {
  return promptObjectKey({
    message: 'Enter release flow name',
    validate: (value) => validateReleaseFlowName(value, existingNames),
  });
}

/**
 * The answer pre-filled for a release branch: the remote's default branch,
 * else the current branch, else nothing. Never throws.
 */
async function getSuggestedReleaseBranch(): Promise<string | undefined> {
  try {
    return (await getRemoteDefaultBranch()) ?? (await getSymbolicBranchName());
  } catch {
    return undefined;
  }
}
