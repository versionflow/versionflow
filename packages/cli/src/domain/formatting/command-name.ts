import { tokens } from './tokens.js';

/** Names a CLI subcommand — something the user could type. */
export function commandName(value: string): string {
  return tokens.accent(value);
}
