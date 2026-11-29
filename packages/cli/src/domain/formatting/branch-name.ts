import { tokens } from './tokens.js';

export function branchName(value: string): string {
  return tokens.accent(value);
}
