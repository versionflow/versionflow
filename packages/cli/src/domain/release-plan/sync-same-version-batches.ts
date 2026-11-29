import type { BumpIntents } from '../../shared/types/release.js';
import type { SameVersionBatch } from './same-version-batch.js';
import type { VersionBumpType } from '@versionflow/config';
import { highestBumpType } from '../versions/index.js';

/**
 * Gives every member of a batch the highest bump type any member holds; a
 * member without an intent gets one. A batch in which no member has an intent
 * is left alone.
 *
 * Mutates `intents` in place. Returns whether anything changed.
 */
export function syncSameVersionBatches(
  intents: BumpIntents,
  batches: SameVersionBatch[],
): boolean {
  let changed = false;

  for (const batch of batches) {
    const memberIntents = batch.packages.flatMap((packageName) => {
      const intent = intents[packageName];
      return intent ? [intent] : [];
    });

    if (memberIntents.length === 0) {
      continue;
    }

    const sharedBumpType = memberIntents.reduce<VersionBumpType>(
      (highest, intent) => highestBumpType(highest, intent.bumpType),
      'patch',
    );

    for (const packageName of batch.packages) {
      const existing = intents[packageName];

      if (!existing) {
        intents[packageName] = {
          bumpType: sharedBumpType,
          messagesPerCategory: {},
        };
        changed = true;
        continue;
      }

      if (existing.bumpType !== sharedBumpType) {
        existing.bumpType = sharedBumpType;
        changed = true;
      }
    }
  }

  return changed;
}
