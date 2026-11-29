import path from 'node:path';
import { tokens } from './tokens.js';

export function changesetName(absolutePath: string): string {
  return tokens.accent(path.basename(absolutePath));
}
