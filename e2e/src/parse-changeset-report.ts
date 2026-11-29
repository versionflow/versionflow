import type { StatusReport } from './parse-status-report.js';

/**
 * The `changeset --json` contract as the e2e suite sees it: each written file
 * as `status --json` shows a pending changeset, plus its flow. Declared here
 * for the same reason `StatusReport` is.
 */
export type ChangesetReport = {
  changesets: ({
    flow: string;
  } & StatusReport['flows'][number]['pendingChangesets'][number])[];
};

/**
 * Parse the whole of `changeset --json` stdout. Throws if anything but one
 * JSON document is on it.
 */
export function parseChangesetReport(stdout: string): ChangesetReport {
  return JSON.parse(stdout) as ChangesetReport;
}
