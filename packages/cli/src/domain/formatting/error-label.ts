import { tokens } from './tokens.js';

/** The word `error` in bold red. */
export function errorLabel(): string {
  return tokens.danger.bold('error');
}
