import type { HelpExample } from '../../shared/types/help-example.js';

/** The "Examples:" section of `versionflow publish --help`. */
export const PUBLISH_HELP_EXAMPLES: readonly HelpExample[] = [
  {
    description: 'Show the publish plan without publishing',
    command: 'versionflow publish --dry-run',
  },
  {
    description:
      'Publish without the confirmation prompt (e.g. in CI) and write a JSON report',
    command: 'versionflow publish --yes --report-file report.json',
  },
  {
    description: 'Publish some flows only',
    command: 'versionflow publish --flows main --yes',
  },
];
