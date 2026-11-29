import { createGit } from './create-git.js';

/**
 * The branch HEAD points at, also on an unborn HEAD (a repository with no
 * commits yet). `undefined` on a detached HEAD, outside a repository, or when
 * git fails. Never throws.
 */
export async function getSymbolicBranchName(
  cwd?: string,
): Promise<string | undefined> {
  try {
    const branch = await createGit(cwd).raw([
      'symbolic-ref',
      '--quiet',
      '--short',
      'HEAD',
    ]);

    return branch.trim() || undefined;
  } catch {
    return undefined;
  }
}
