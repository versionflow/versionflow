import { tokens } from './tokens.js';

export function gitTagName(value: string): string {
  return tokens.accent(value);
}
