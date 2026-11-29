import fs from 'node:fs/promises';

export async function makeDirectory(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}
