import { createGit } from './create-git.js';

export async function getGitRoot(cwd?: string): Promise<string | undefined> {
  try {
    const root = await createGit(cwd).raw(['rev-parse', '--show-toplevel']);

    return root.trim() || undefined;
  } catch {
    return undefined;
  }
}
