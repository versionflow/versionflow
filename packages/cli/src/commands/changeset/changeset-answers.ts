import type { ChangeDetails } from '../../shared/types/change-details.js';
import type { VersionBumpType } from '@versionflow/config';

/**
 * Answers to `changeset`'s questions that flags already gave. Anything left
 * undefined is asked interactively, or reported missing without a TTY.
 */
export type ChangesetAnswers = {
  packages?: string[];
  message?: string;
  /** Set when flags settled the change details on their own. */
  changeDetails?: ChangeDetails;
  /**
   * Set when flags gave half of a manual answer — `--bump` without `--label`
   * or the reverse. The preset question then counts as answered ("manual").
   */
  partialChangeDetails?: {
    bumpType?: VersionBumpType;
    changelogCategoryLabel?: string;
  };
};
