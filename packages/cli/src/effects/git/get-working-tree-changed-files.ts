import { createGit } from './create-git.js';

/**
 * Staged, unstaged and untracked paths, relative to the git root and
 * unquoted. A directory with only untracked files is listed as the directory
 * itself; a rename or copy lists both its new and its original path.
 */
export async function getWorkingTreeChangedFiles(
  cwd?: string,
): Promise<string[]> {
  try {
    const output = await createGit(cwd).raw(['status', '--porcelain', '-z']);
    const fields = output.split('\0').filter((field) => field !== '');
    const paths: string[] = [];

    for (let index = 0; index < fields.length; index++) {
      const field = fields[index];

      if (field === undefined) {
        continue;
      }

      // Each record is `XY <path>`; X and Y are the index and worktree status.
      const status = field.slice(0, 2);
      const filePath = field.slice(3);

      if (filePath !== '') {
        paths.push(filePath);
      }

      // A rename or copy is followed by its original path as a separate field.
      // Both sides matter: a file moved between packages changed them both.
      if (status.startsWith('R') || status.startsWith('C')) {
        index++;
        const originalPath = fields[index];

        if (originalPath !== undefined && originalPath !== '') {
          paths.push(originalPath);
        }
      }
    }

    return paths;
  } catch {
    return [];
  }
}
