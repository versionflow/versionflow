import { tokens } from './tokens.js';

export function hint(value: string): string {
  return tokens.muted(value);
}
