import { heading, hint } from '../../../../domain/formatting/index.js';
import { clearScreen } from '../../../../effects/process/index.js';
import { logger } from '../../../../effects/terminal/index.js';

export function startNewConfigPrompt() {
  clearScreen();
  printHeader();
}

function printHeader() {
  logger.info(heading('Initializing VersionFlow configuration'));

  logger.info('');
  logger.info(
    hint(
      'You can edit the configuration file at any time later.' +
        '\n' +
        'Read the docs at https://versionflow.github.io/versionflow/ to understand what configuration options you need.',
    ),
  );

  logger.info('');
}
