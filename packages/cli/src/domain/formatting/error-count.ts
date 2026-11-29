import { tokens } from './tokens.js';

export function errorCount(count: number): string {
  return tokens.danger.bold(String(count));
}
