import { tokens } from './tokens.js';

export function ordinal(position: number): string {
  return tokens.emphasis(`${String(position)}.`);
}
