import { createGit } from './create-git.js';

export async function listRemotes(cwd?: string): Promise<string[]> {
  try {
    const output = await createGit(cwd).raw(['remote']);

    return output
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '');
  } catch {
    return [];
  }
}
