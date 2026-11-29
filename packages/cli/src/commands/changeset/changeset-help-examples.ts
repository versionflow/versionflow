import type { HelpExample } from '../../shared/types/help-example.js';

/** The "Examples:" section of `versionflow changeset --help`. */
export const CHANGESET_HELP_EXAMPLES: readonly HelpExample[] = [
  {
    description:
      'Take the bump type and changelog label from a change preset in config.json',
    command:
      'versionflow changeset --packages @vf/widget --message "Add a retry option" --preset feature',
  },
  {
    description: 'Set the bump type and label yourself, for several packages',
    command:
      'versionflow changeset --packages @vf/widget,@vf/core --message "Fix timeout" --bump patch --label Fixes',
  },
  {
    description: 'Record a change that needs no release',
    command:
      'versionflow changeset --packages @vf/widget --message "Tidy" --exclude-from-changelog',
  },
  {
    description:
      'Print the written changeset(s) as JSON, e.g. to read the file path in a script',
    command:
      'versionflow changeset --packages @vf/widget --message "Add a retry option" --preset feature --json',
  },
  {
    description: 'Answer everything interactively in a terminal',
    command: 'versionflow changeset',
  },
];
