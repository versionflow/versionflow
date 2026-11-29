import { createGit } from './create-git.js';

/**
 * Three-dot: what this branch added since it forked, not how the two tips
 * differ. Commits that landed on the base afterwards are excluded.
 *
 * Returns `undefined` when the diff could not be taken at all — most notably
 * when `baseRef` has no merge base with `HEAD` (unrelated histories). That is
 * distinct from an empty diff, which is `[]`.
 */
export async function getCommittedChangedFiles(
  baseRef: string,
  cwd?: string,
): Promise<string[] | undefined> {
  try {
    const output = await createGit(cwd).raw([
      'diff',
      '--name-only',
      `${baseRef}...HEAD`,
    ]);

    return output
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '');
  } catch {
    return undefined;
  }
}
