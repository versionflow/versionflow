import { confirm } from '@inquirer/prompts';

/**
 * Asks before publishing. Resolves `false` on "no"; Ctrl-C rejects with an
 * `ExitPromptError`.
 */
export async function promptConfirmPublish(): Promise<boolean> {
  return confirm({ message: 'Publish the packages listed above?' });
}
