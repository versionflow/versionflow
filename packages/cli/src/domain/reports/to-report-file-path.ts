import path from 'node:path';

/**
 * A file path as JSON reports give it: relative to the workspace root, with
 * `/` separators on every platform.
 */
export function toReportFilePath(
  workspaceRoot: string,
  absoluteFilePath: string,
): string {
  return path
    .relative(workspaceRoot, absoluteFilePath)
    .split(path.sep)
    .join('/');
}
