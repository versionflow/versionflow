import type { ReleasePlan } from '../../shared/types/release.js';
import {
  fileExists,
  makeDirectory,
  readTextFile,
  writeTextFile,
} from '../../effects/fs/index.js';
import { getFlowStateAbsolutePath } from '@versionflow/config';
import path from 'node:path';
import { getWorkspaceRoot } from '../../effects/process/index.js';

export async function updateFlowStates(
  releasePlan: ReleasePlan,
  originalFiles: Record<string, string | undefined>,
): Promise<void> {
  for (const [flowName, updatedFlowState] of Object.entries(
    releasePlan.updatedFlowStates,
  )) {
    const flowStateFilePath = getFlowStateAbsolutePath(
      getWorkspaceRoot(),
      flowName,
    );

    const stateFileExists = await fileExists(flowStateFilePath);
    const originalRawContent = stateFileExists
      ? await readTextFile(flowStateFilePath)
      : undefined;

    originalFiles[flowStateFilePath] = originalRawContent;

    const newContent = JSON.stringify(updatedFlowState, null, 2) + '\n';

    await makeDirectory(path.dirname(flowStateFilePath));

    await writeTextFile(flowStateFilePath, newContent);
  }
}
