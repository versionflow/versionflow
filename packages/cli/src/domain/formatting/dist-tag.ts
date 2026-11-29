import { tokens } from './tokens.js';

export function distTag(value: string): string {
  return tokens.channel(value);
}
