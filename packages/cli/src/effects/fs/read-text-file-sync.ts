import { readFileSync } from 'node:fs';

export function readTextFileSync(filePath: string): string {
  return readFileSync(filePath, 'utf-8');
}
