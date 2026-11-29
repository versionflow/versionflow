import fs from 'node:fs/promises';

export async function readTextFile(fileAbsolutePath: string): Promise<string> {
  return fs.readFile(fileAbsolutePath, 'utf-8');
}
