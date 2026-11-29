import { createGit } from './create-git.js';

/**
 * Every local and remote-tracking branch, mapped to the commit it points at.
 */
export async function listExistingRefs(
  cwd?: string,
): Promise<Map<string, string>> {
  try {
    const output = await createGit(cwd).raw([
      'for-each-ref',
      '--format=%(refname:short) %(objectname)',
      'refs/heads',
      'refs/remotes',
    ]);

    const refs = new Map<string, string>();

    for (const line of output.split('\n')) {
      const [refName, sha] = line.trim().split(' ');

      if (refName !== undefined && sha !== undefined && refName !== '') {
        refs.set(refName, sha);
      }
    }

    return refs;
  } catch {
    return new Map();
  }
}
