import { filePath } from './file-path.js';

/**
 * The message for a publish report that could not be written; the report's
 * path is shown relative to `workspaceRoot`.
 */
export function formatReportWriteFailure(
  failure: { reportFilePath: string; reason: string },
  workspaceRoot: string,
): string {
  return `Could not write the publish report to ${filePath(failure.reportFilePath, workspaceRoot)}: ${failure.reason}`;
}
