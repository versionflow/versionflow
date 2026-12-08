import { rmSync } from 'node:fs';

/** Deletes the file at `path`, if there is one. */
export function removeFile(path: string): void {
  rmSync(path, { force: true });
}
