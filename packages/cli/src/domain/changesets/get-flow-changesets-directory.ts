import { getConfigAbsolutePath } from '@versionflow/config';
import path from 'node:path';

/** The directory that holds a flow's changeset files: `.versionflow/<flow>`. */
export function getFlowChangesetsDirectory(
  workspaceRoot: string,
  flowName: string,
): string {
  return path.join(
    path.dirname(getConfigAbsolutePath(workspaceRoot)),
    flowName,
  );
}
