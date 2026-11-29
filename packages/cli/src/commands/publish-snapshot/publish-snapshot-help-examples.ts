import type { HelpExample } from '../../shared/types/help-example.js';

/** The "Examples:" section of `versionflow publish-snapshot --help`. */
export const PUBLISH_SNAPSHOT_HELP_EXAMPLES: readonly HelpExample[] = [
  {
    description: 'Show the snapshot plan without publishing',
    command:
      'versionflow publish-snapshot --packages @vf/widget --registry http://localhost:4873 --dry-run',
  },
  {
    description:
      'Publish under a dist-tag without prompting and write a JSON report (registry from snapshot.registry in config.json)',
    command:
      'versionflow publish-snapshot --packages @vf/widget --tag pr-42 --yes --report-file report.json',
  },
  {
    description: 'Pick the packages interactively in a terminal',
    command: 'versionflow publish-snapshot --registry http://localhost:4873',
  },
];
