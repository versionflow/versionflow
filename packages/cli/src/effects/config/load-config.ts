import {
  getConfigAbsolutePath,
  resolveConfigAndFlowStates,
} from '@versionflow/config';

import type { ConfigLoadResult } from '../../shared/types/config-load-result.js';
import { fileExists } from '../fs/index.js';

/**
 * Reads `.versionflow/config.json` and the flow-state files under
 * `workspaceRoot`. Returns the config and flow states, or the failure as a
 * value. Never caches, logs or exits; a throw (e.g. `EISDIR`) passes through.
 */
export async function loadConfig(
  workspaceRoot: string,
): Promise<ConfigLoadResult> {
  const configAbsolutePath = getConfigAbsolutePath(workspaceRoot);

  if (!(await fileExists(configAbsolutePath))) {
    return { configAbsolutePath, configNotFound: true };
  }

  const resolveResult = await resolveConfigAndFlowStates(workspaceRoot);

  if ('problems' in resolveResult) {
    return { configAbsolutePath, problems: resolveResult.problems };
  }

  return resolveResult;
}
