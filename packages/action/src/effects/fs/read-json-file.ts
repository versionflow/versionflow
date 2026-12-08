import { readFileSync } from 'node:fs';

/** Reads and parses a JSON file; throws when it is missing or not JSON. */
export function readJsonFile(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'));
}
