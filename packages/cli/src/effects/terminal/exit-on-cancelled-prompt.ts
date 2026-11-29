import { SIGINT_EXIT_CODE } from '../../shared/constants/sigint-exit-code.js';
import { exitProcess } from '../process/index.js';
import { isExitPromptError } from './is-exit-prompt-error.js';
import { logger } from './logger.js';

/**
 * Given the `ExitPromptError` that `@inquirer/prompts` rejects with on Ctrl-C,
 * prints `Cancelled.` and exits with code 130. Any other error is rethrown
 * untouched.
 */
export function exitOnCancelledPrompt(error: unknown): never {
  if (!isExitPromptError(error)) {
    throw error;
  }

  logger.error('Cancelled.');
  exitProcess(SIGINT_EXIT_CODE);
}
