import { createGit } from './create-git.js';

const ORIGIN_PREFIX = 'origin/';

/**
 * The default branch of the `origin` remote, read from the
 * `refs/remotes/origin/HEAD` that `git clone` writes. `undefined` when there is
 * no such ref (no remote, or a repository that was not cloned) or anything
 * else goes wrong. Never throws.
 */
export async function getRemoteDefaultBranch(
  cwd?: string,
): Promise<string | undefined> {
  try {
    const ref = (
      await createGit(cwd).raw([
        'symbolic-ref',
        '--quiet',
        '--short',
        'refs/remotes/origin/HEAD',
      ])
    ).trim();

    if (!ref.startsWith(ORIGIN_PREFIX)) {
      return undefined;
    }

    return ref.slice(ORIGIN_PREFIX.length) || undefined;
  } catch {
    return undefined;
  }
}
