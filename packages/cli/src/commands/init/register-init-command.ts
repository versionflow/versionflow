import { getConfigAbsolutePath } from '@versionflow/config';

import type { Command } from 'commander';
import { INIT_HELP_EXAMPLES } from './init-help-examples.js';
import { INIT_OPTION } from './init-option.js';
import { resolveInitFlags } from './resolve-init-flags.js';
import type { GlobalOptions } from '../../shared/types/global-options.js';
import { fileExists } from '../../effects/fs/index.js';
import {
  formatFatalError,
  formatHelpExamples,
  formatOptionProblems,
} from '../../domain/formatting/index.js';
import { logger } from '../../effects/terminal/index.js';
import { promptConfig } from './prompts/prompt-config.js';
import { readWorkspacePackages } from '../../effects/workspace/index.js';
import { startNewConfigPrompt } from './prompts/utils/start-new-config-prompt.js';
import { writeConfigFile } from './write-config-file.js';
import { writeDefaultConfig } from './write-default-config.js';
import {
  canPrompt,
  exitProcess,
  getWorkspaceRoot,
} from '../../effects/process/index.js';

type InitOptions = {
  yes?: boolean;
  releaseBranch?: string;
};

export function registerInitCommand(program: Command) {
  program
    .command('init')
    .description('Set up release flows.')
    .option(
      INIT_OPTION.yes,
      'Write a default configuration without prompting: one stable release flow named "default" with every workspace package.',
    )
    .option(
      `${INIT_OPTION.releaseBranch} <branch>`,
      `Release branch for the default flow. Required with ${INIT_OPTION.yes}, and only used with it.`,
    )
    .addHelpText('after', formatHelpExamples(INIT_HELP_EXAMPLES))
    .action(async (options: InitOptions, command: Command) => {
      if (await fileExists(getConfigAbsolutePath(getWorkspaceRoot()))) {
        logger.error(
          formatFatalError(
            {
              message: 'Configuration file already exists',
              location: {
                kind: 'file',
                value: getConfigAbsolutePath(getWorkspaceRoot()),
              },
            },
            getWorkspaceRoot(),
          ),
        );
        exitProcess(1);
      }

      const resolved = resolveInitFlags(
        options,
        canPrompt(command.optsWithGlobals<GlobalOptions>().interactive),
      );

      if ('problems' in resolved) {
        logger.error(formatOptionProblems(resolved.problems));
        exitProcess(1);
      }

      if (resolved.mode === 'default') {
        await writeDefaultConfig(resolved.releaseBranch);
        return;
      }

      // The first screen starts before the workspace is read, so a failed read
      // is reported under the header.
      startNewConfigPrompt();
      const packagesState = await readWorkspacePackages(getWorkspaceRoot());
      const config = await promptConfig(packagesState);

      await writeConfigFile(config);
    });
}
