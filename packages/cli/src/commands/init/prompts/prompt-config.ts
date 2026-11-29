import type { PackagesState } from '../../../shared/types/packages-state.js';
import type { VersionflowConfig } from '@versionflow/config';
import { promptAddNewChangePreset } from './prompt-add-new-change-preset.js';
import { promptAndAddNewReleaseFlow } from './prompt-and-add-new-release-flow.js';
import { promptNextAction } from './prompt-next-action.js';
import { startNewConfigPrompt } from './utils/start-new-config-prompt.js';

export async function promptConfig(
  packagesState: PackagesState,
): Promise<VersionflowConfig> {
  const config: VersionflowConfig = {
    releaseFlows: {},
  };

  // The command has already started the first screen.
  let nextAction = await promptNextAction(config, packagesState);

  while (nextAction !== 'finish') {
    switch (nextAction) {
      case 'add-flow':
        await promptAndAddNewReleaseFlow(config, packagesState);
        break;
      case 'add-change-preset':
        await promptAddNewChangePreset(config);
        break;
    }

    startNewConfigPrompt();
    nextAction = await promptNextAction(config, packagesState);
  }

  return config;
}
