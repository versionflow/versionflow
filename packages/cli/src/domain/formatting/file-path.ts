import { tokens } from './tokens.js';
import { toWorkspaceRelativePath } from './to-workspace-relative-path.js';

export function filePath(absolutePath: string, workspaceRoot: string): string {
  return tokens.accent(toWorkspaceRelativePath(absolutePath, workspaceRoot));
}
