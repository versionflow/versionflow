import { confirm } from '@inquirer/prompts';

/**
 * Asks whether a major bump picked at a prompt is intended. Resolves `false`
 * on "no"; Ctrl-C rejects with an `ExitPromptError`.
 */
export async function promptConfirmMajorBump(): Promise<boolean> {
  return confirm({
    message:
      'This changeset includes a major version bump. Please confirm that this is intentional.',
  });
}
