import fs from 'node:fs/promises';

export async function removeFile(filePath: string): Promise<void> {
  await fs.unlink(filePath);
}
