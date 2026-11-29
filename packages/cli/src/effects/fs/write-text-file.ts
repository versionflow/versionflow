import fs from 'node:fs/promises';

export async function writeTextFile(
  filePath: string,
  content: string,
): Promise<void> {
  await fs.writeFile(filePath, content, 'utf-8');
}
