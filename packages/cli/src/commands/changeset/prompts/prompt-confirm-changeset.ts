import { confirm } from '@inquirer/prompts';

/**
 * Asks whether the answered changeset is the one to write. Resolves `false`
 * on "no"; Ctrl-C rejects with an `ExitPromptError`.
 */
export async function promptConfirmChangeset(): Promise<boolean> {
  return confirm({ message: 'Is this your desired changeset?' });
}
