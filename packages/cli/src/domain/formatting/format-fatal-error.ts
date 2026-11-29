import type { CommonProblem } from '@versionflow/config';
import { errorLabel } from './error-label.js';
import { formatError } from './format-error.js';

/**
 * The one line a command prints before it exits on a problem. The root is
 * used only for a file location, to show that path relative to it.
 */
export function formatFatalError(
  problem: CommonProblem,
  workspaceRoot: string,
): string {
  return `${errorLabel()}  ${formatError(problem, workspaceRoot)}`;
}
