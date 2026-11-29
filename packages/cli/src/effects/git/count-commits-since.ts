import { createGit } from './create-git.js';

/**
 * How many commits HEAD has that `ref` does not: the distance of HEAD from
 * its merge base with `ref`.
 */
export async function countCommitsSince(
  ref: string,
  cwd?: string,
): Promise<number | undefined> {
  try {
    const output = await createGit(cwd).raw([
      'rev-list',
      '--count',
      `${ref}..HEAD`,
    ]);
    const count = Number.parseInt(output.trim(), 10);

    return Number.isNaN(count) ? undefined : count;
  } catch {
    return undefined;
  }
}
