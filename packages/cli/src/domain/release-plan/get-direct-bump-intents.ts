import type {
  BumpIntents,
  ChangesetReleasePlan,
} from '../../shared/types/release.js';

import { highestBumpType } from '../versions/index.js';

/**
 * For each package mentioned in the changesets, get the highest bump type and all changelog messages per category.
 */
export function getDirectBumpIntents(
  changesetsReleasePlan: ChangesetReleasePlan,
): BumpIntents {
  const intents = Object.create(null) as BumpIntents;

  for (const [, flowReleasePlan] of Object.entries(changesetsReleasePlan)) {
    for (const changeset of flowReleasePlan.changesets) {
      // Changesets excluded from the changelog record a change that ships
      // nothing: no version bump and no changelog entry.
      if (changeset.excludeFromChangelog) {
        continue;
      }

      const { bumpType, changelogCategoryLabel } = changeset;

      if (!bumpType || !changelogCategoryLabel) {
        throw new Error(
          `Changeset ${changeset.absoluteFilePath} is not excluded from the changelog but is missing "bumpType" or "changelogCategoryLabel". This is likely a bug in VersionFlow. Please report it to the maintainers.`,
        );
      }

      for (const packageName of changeset.packages) {
        const existing = intents[packageName];

        if (!existing) {
          const messagesPerCategory = Object.create(null) as Record<
            string,
            string[]
          >;
          messagesPerCategory[changelogCategoryLabel] = [changeset.message];
          intents[packageName] = { bumpType, messagesPerCategory };
          continue;
        }

        existing.bumpType = highestBumpType(existing.bumpType, bumpType);

        const messages =
          existing.messagesPerCategory[changelogCategoryLabel] ?? [];
        messages.push(changeset.message);
        existing.messagesPerCategory[changelogCategoryLabel] = messages;
      }
    }
  }

  return intents;
}
