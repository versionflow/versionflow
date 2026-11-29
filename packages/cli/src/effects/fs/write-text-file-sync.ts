import { writeFileSync } from 'node:fs';

export function writeTextFileSync(filePath: string, content: string): void {
  writeFileSync(filePath, content, 'utf-8');
}
