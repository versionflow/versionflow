import path from 'node:path';

export function getConfigAbsolutePath(workspaceRoot: string): string {
  return path.join(workspaceRoot, '.versionflow', 'config.json');
}
