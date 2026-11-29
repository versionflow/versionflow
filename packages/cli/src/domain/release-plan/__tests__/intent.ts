import type { VersionBumpType } from '@versionflow/config';
import type { BumpIntents } from '../../../shared/types/release.js';

export function intent(
  bumpType: VersionBumpType,
  messagesPerCategory: Record<string, string[]> = {},
): BumpIntents[string] {
  return { bumpType, messagesPerCategory };
}
