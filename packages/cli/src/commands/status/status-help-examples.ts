import type { HelpExample } from '../../shared/types/help-example.js';

/** The "Examples:" section of `versionflow status --help`. */
export const STATUS_HELP_EXAMPLES: readonly HelpExample[] = [
  {
    description: 'Preview what "versionflow version" would do on this branch',
    command: 'versionflow status',
  },
  {
    description:
      'Get the preview as JSON; read "hasReleases" to decide whether to run version',
    command: 'versionflow status --json',
  },
  {
    description: 'Preview only some flows',
    command: 'versionflow status --flows main,docs --json',
  },
  {
    description:
      'Preview a release branch without checking it out, e.g. in a pull request job',
    command: 'versionflow status --branch release/next --json',
  },
];
