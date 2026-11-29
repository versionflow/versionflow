import { tokens } from './tokens.js';

export function pkgName(value: string): string {
  return tokens.emphasis(value);
}
