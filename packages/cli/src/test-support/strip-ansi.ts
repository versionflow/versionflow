import { stripVTControlCharacters } from 'node:util';

/** Returns `value` without its ANSI escape sequences. */
export function stripAnsi(value: string): string {
  return stripVTControlCharacters(value);
}
