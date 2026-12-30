import { copyFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

/** Copies a file, creating the folders of `to`; throws when `from` does not exist. */
export function copyFile(from: string, to: string): void {
  mkdirSync(path.dirname(to), { recursive: true });
  copyFileSync(from, to);
}
