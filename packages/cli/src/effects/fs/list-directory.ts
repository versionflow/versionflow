import fs from 'node:fs/promises';

/**
 * The names of the entries in a directory, unsorted: in the file system's
 * order, which differs between machines.
 */
export async function listDirectory(dirPath: string): Promise<string[]> {
  return fs.readdir(dirPath);
}
