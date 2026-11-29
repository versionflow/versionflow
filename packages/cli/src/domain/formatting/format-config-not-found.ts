import { commandName } from './command-name.js';
import { filePath } from './file-path.js';

/**
 * The message for a missing `.versionflow/config.json`: the path it was
 * looked for at, shown relative to `workspaceRoot`, and how to create one.
 */
export function formatConfigNotFound(
  configAbsolutePath: string,
  workspaceRoot: string,
): string {
  return (
    `Configuration file not found at ${filePath(configAbsolutePath, workspaceRoot)}. ` +
    `Run "${commandName('versionflow init')}" to create one, ` +
    `or run versionflow from the repository root if it already exists.`
  );
}
