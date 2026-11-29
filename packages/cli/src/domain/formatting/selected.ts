import { tokens } from './tokens.js';

export function selected(value: string): string {
  return tokens.success(value);
}
