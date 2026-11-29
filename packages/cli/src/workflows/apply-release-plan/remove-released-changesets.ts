import type { ReleasePlan } from '../../shared/types/release.js';
import { readTextFile, removeFile } from '../../effects/fs/index.js';

export async function removeReleasedChangesets(
  releasePlan: ReleasePlan,
  originalFiles: Record<string, string | undefined>,
): Promise<void> {
  for (const changesetAbsolutePath of releasePlan.changesetPathsToRemove) {
    const originalContent = await readTextFile(changesetAbsolutePath);
    originalFiles[changesetAbsolutePath] = originalContent;
    await removeFile(changesetAbsolutePath);
  }
}
