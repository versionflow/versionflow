import type { PackagesState } from '../../../shared/types/packages-state.js';
import type { VersionflowConfig } from '@versionflow/config';
import { hint } from '../../../domain/formatting/index.js';
import { select } from '@inquirer/prompts';

type InitConfigUserChoice = 'add-flow' | 'add-change-preset' | 'finish';

export async function promptNextAction(
  configState: VersionflowConfig,
  packagesState: PackagesState,
): Promise<InitConfigUserChoice> {
  const totalPackagesInRepo = Object.keys(packagesState).length;
  const totalPackagesInFlows = Object.values(configState.releaseFlows).flatMap(
    (flow) => flow.include,
  ).length;

  const allPackagesAreInReleaseFlows =
    totalPackagesInFlows === totalPackagesInRepo;

  const totalCreatedFlows = Object.keys(configState.releaseFlows).length;
  const totalCreatedChagnePresets = Object.keys(
    configState.changePresets || {},
  ).length;

  const answer = await select<InitConfigUserChoice>({
    message: 'Select next action',
    choices: [
      {
        name:
          'Add a release flow ' +
          (allPackagesAreInReleaseFlows
            ? `${hint('(all packages assigned already)')} `
            : '') +
          hint(`(${String(totalCreatedFlows)} created)`),
        value: 'add-flow',
        description: 'Add a release flow configuration. At least one required.',
        disabled: allPackagesAreInReleaseFlows,
      },
      {
        name:
          'Add a change preset ' +
          hint(`(${String(totalCreatedChagnePresets)} created)`),
        value: 'add-change-preset',
        description:
          'Add a preset for changesets that has predefined version bump type and a changelog section title.',
      },
      {
        name: 'Finish setup',
        value: 'finish',
        disabled: totalCreatedFlows === 0,
      },
    ],
  });

  return answer;
}
