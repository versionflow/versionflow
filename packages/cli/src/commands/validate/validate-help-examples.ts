import type { HelpExample } from '../../shared/types/help-example.js';

/** The "Examples:" section of `versionflow validate --help`. */
export const VALIDATE_HELP_EXAMPLES: readonly HelpExample[] = [
  {
    description:
      'Check the config and every changeset; exits 1 on any problem (e.g. on a pull request)',
    command: 'versionflow validate',
  },
  {
    description:
      'Get the result as JSON; read "valid" and "problems" from a script',
    command: 'versionflow validate --json',
  },
];
