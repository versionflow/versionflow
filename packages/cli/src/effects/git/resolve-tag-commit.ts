import { createGit } from './create-git.js';

/**
 * The commit a tag points at, peeled through annotated tags, so a lightweight
 * tag and an annotated tag on the same commit resolve the same. `undefined`
 * when no tag of that name exists.
 */
export async function resolveTagCommit(
  tagName: string,
  cwd?: string,
): Promise<string | undefined> {
  try {
    const output = await createGit(cwd).raw([
      'rev-parse',
      '--verify',
      '--quiet',
      `refs/tags/${tagName}^{commit}`,
    ]);

    return output.trim() || undefined;
  } catch {
    return undefined;
  }
}
