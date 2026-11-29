import { errorLabel } from './error-label.js';
import { errorCount } from './error-count.js';

import { formatProblemList } from './format-problem-list.js';

/**
 * The message for the problems with the options a command was run with: a
 * header with their count, then every problem on a numbered line.
 */
export function formatOptionProblems(problems: string[]): string {
  const header = `${errorLabel()}  Encountered ${errorCount(problems.length)} problem(s) with the command options:`;

  return `${header}\n${formatProblemList(problems)}\n`;
}
