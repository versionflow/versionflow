import { CHANGESET_OPTION } from './changeset-option.js';
import type { ChangesetAnswers } from './changeset-answers.js';
import { REQUIRED_WHEN_NOT_INTERACTIVE } from '../../shared/constants/required-when-not-interactive.js';

/**
 * The questions flags left unanswered, phrased as the flags that would answer
 * them.
 */
export function findMissingChangesetAnswers(
  answers: ChangesetAnswers,
): string[] {
  const missing: string[] = [];

  if (answers.packages === undefined) {
    missing.push(requiredWhenNotInteractive(CHANGESET_OPTION.packages));
  }

  if (answers.changeDetails === undefined) {
    if (answers.partialChangeDetails?.bumpType !== undefined) {
      missing.push(requiredWhenNotInteractive(CHANGESET_OPTION.label));
    } else if (
      answers.partialChangeDetails?.changelogCategoryLabel !== undefined
    ) {
      missing.push(requiredWhenNotInteractive(CHANGESET_OPTION.bump));
    } else {
      missing.push(
        `One of ${CHANGESET_OPTION.preset}, ${CHANGESET_OPTION.bump} with ${CHANGESET_OPTION.label}, or ${CHANGESET_OPTION.excludeFromChangelog} ${REQUIRED_WHEN_NOT_INTERACTIVE}`,
      );
    }
  }

  if (answers.message === undefined) {
    missing.push(requiredWhenNotInteractive(CHANGESET_OPTION.message));
  }

  return missing;
}

function requiredWhenNotInteractive(flag: string): string {
  return `${flag} ${REQUIRED_WHEN_NOT_INTERACTIVE}`;
}
