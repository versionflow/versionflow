import { redactRegistryCredentials } from '../publish-plan/index.js';
import { tokens } from './tokens.js';

/** A registry URL as shown to the user: never with its credentials. */
export function registryUrl(value: string): string {
  return tokens.accent(redactRegistryCredentials(value));
}
