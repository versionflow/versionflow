import { access } from 'node:fs/promises';

/** Whether a file or directory exists at `filePath`. */
export async function pathExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}
