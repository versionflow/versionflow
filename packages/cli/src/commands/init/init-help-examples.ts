import type { HelpExample } from '../../shared/types/help-example.js';

/** The "Examples:" section of `versionflow init --help`. */
export const INIT_HELP_EXAMPLES: readonly HelpExample[] = [
  {
    description:
      'Write the default config without prompting, releasing from main',
    command: 'versionflow init --yes --release-branch main',
  },
  {
    description: 'Build the config by answering questions in a terminal',
    command: 'versionflow init',
  },
];
