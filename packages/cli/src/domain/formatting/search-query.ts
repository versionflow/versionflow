import { tokens } from './tokens.js';

/** The live filter text in a searchable prompt. */
export function searchQuery(value: string): string {
  return tokens.accent(value);
}
