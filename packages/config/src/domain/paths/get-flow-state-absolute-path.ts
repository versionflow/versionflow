import { getConfigAbsolutePath } from './get-config-absolute-path.js';
import path from 'node:path';

export function getFlowStateAbsolutePath(
  workspaceRoot: string,
  flowName: string,
): string {
  const configDirectory = path.dirname(getConfigAbsolutePath(workspaceRoot));

  return path.join(configDirectory, flowName, 'state.json');
}
