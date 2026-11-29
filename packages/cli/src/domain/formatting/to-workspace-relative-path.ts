import path from 'node:path';

/**
 * Paths that escape the workspace root keep their absolute form so they stay
 * unambiguous.
 */
export function toWorkspaceRelativePath(
  absolutePath: string,
  workspaceRoot: string,
): string {
  const relativePath = path.relative(workspaceRoot, absolutePath);

  return relativePath === '' || relativePath.startsWith('..')
    ? absolutePath
    : relativePath;
}
