import type { StatusReportChangeset } from './status-report.js';

/** A changeset exactly as `status --json` shows it, plus the flow it is in. */
type ChangesetReportChangeset = { flow: string } & StatusReportChangeset;

/**
 * The `changeset --json` document. A public contract: additions are
 * non-breaking, renames and removals are breaking.
 */
export type ChangesetReport = {
  /** One entry per file written: one per flow that includes a chosen package. */
  changesets: ChangesetReportChangeset[];
};
