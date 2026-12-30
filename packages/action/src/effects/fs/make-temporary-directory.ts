import { mkdtempSync } from 'node:fs';
import path from 'node:path';

/** Creates a new empty directory under the existing directory `parent` and returns its path; throws when `parent` is ''. */
export function makeTemporaryDirectory(parent: string): string {
  if (parent === '') throw new Error('The parent directory is not set.');
  return mkdtempSync(path.join(parent, 'vf-'));
}
