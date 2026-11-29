import type { CommonProblem } from '@versionflow/config';
import { errorMessage } from './error-message.js';
import { filePath } from './file-path.js';
import { jsonPath } from './json-path.js';

export function formatError(
  error: CommonProblem,
  workspaceRoot: string,
): string {
  if (!error.location) {
    return errorMessage(error.message);
  }

  return error.location.kind === 'file'
    ? `${errorMessage(error.message)} in ${filePath(error.location.value, workspaceRoot)}`
    : `${errorMessage(error.message)} at ${jsonPath(error.location.value)}`;
}
