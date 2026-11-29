import { createGit } from './create-git.js';

/**
 * The full SHA of the commit HEAD points at. Works in a detached HEAD too.
 * Throws when HEAD does not resolve, for example outside a git repository or
 * before the first commit.
 */
export async function resolveHeadCommit(cwd?: string): Promise<string> {
  const output = await createGit(cwd).raw(['rev-parse', '--verify', 'HEAD']);

  return output.trim();
}
