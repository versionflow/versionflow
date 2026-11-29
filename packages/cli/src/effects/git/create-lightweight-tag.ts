import { createGit } from './create-git.js';

/**
 * Create a lightweight tag on `commit`. Never an annotated tag, so no git
 * identity or signing key is needed: `--no-sign` overrides a `tag.gpgSign`
 * config that would otherwise turn it into a signed, annotated tag. Throws
 * when the tag already exists — an existing tag is never moved.
 */
export async function createLightweightTag(
  tagName: string,
  commit: string,
  cwd?: string,
): Promise<void> {
  await createGit(cwd).raw(['tag', '--no-sign', tagName, commit]);
}
