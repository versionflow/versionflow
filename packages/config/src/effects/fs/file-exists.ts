import fs from 'node:fs/promises';

export async function fileExists(fileAbsolutePath: string): Promise<boolean> {
  try {
    await fs.access(fileAbsolutePath, fs.constants.R_OK);
    return true;
  } catch {
    return false;
  }
}
