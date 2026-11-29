import type { HelpExample } from '../../shared/types/help-example.js';

/** The "Examples:" section of `versionflow version --help`. */
export const VERSION_HELP_EXAMPLES: readonly HelpExample[] = [
  {
    description:
      'Preview first; status runs the same checks and writes nothing',
    command: 'versionflow status',
  },
  {
    description: 'Apply pending changesets for every release flow',
    command: 'versionflow version',
  },
  {
    description: 'Apply pending changesets for some flows only',
    command: 'versionflow version --flows main,docs',
  },
  {
    description:
      'Print the applied release as JSON; "hasReleases" is false when nothing was released',
    command: 'versionflow version --json',
  },
];
