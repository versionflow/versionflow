import { tokens } from './tokens.js';

/** A commit SHA, shortened to the length git itself abbreviates to. */
export function commitSha(value: string): string {
  return tokens.muted(value.slice(0, 7));
}
