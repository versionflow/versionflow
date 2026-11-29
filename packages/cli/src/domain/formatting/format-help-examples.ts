import type { HelpExample } from '../../shared/types/help-example.js';
import { indent } from './indent.js';

/**
 * Renders the "Examples:" section appended to a command's `--help`, as plain
 * text: each description, then its command on the next line.
 */
export function formatHelpExamples(examples: readonly HelpExample[]): string {
  const entries = examples.map(({ description, command }) =>
    [indent(1, `${description}:`), indent(2, `$ ${command}`)].join('\n'),
  );

  return `\nExamples:\n${entries.join('\n\n')}`;
}
