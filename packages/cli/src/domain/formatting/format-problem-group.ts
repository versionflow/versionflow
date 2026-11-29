import { errorLabel } from './error-label.js';
import { errorCount } from './error-count.js';
import { filePath } from './file-path.js';

import type { ValidationProblemGroup } from '../../shared/types/validation-problem-group.js';
import { formatError } from './format-error.js';
import { formatProblemList } from './format-problem-list.js';

export function formatProblemGroup(
  { fileAbsolutePath, activity, problems }: ValidationProblemGroup,
  workspaceRoot: string,
): string {
  const header =
    `${errorLabel()}  Encountered ${errorCount(problems.length)} problem(s) ` +
    `while ${activity} in ${filePath(fileAbsolutePath, workspaceRoot)}:`;

  const body = formatProblemList(
    problems.map((problem) => formatError(problem, workspaceRoot)),
  );

  return `${header}\n${body}\n`;
}
