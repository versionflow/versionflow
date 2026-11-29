import type { StatusReport } from './parse-status-report.js';

/**
 * The `version --json` contract as the e2e suite sees it: the `status --json`
 * document plus the files `version` touched. Declared here for the same reason
 * `StatusReport` is.
 */
export type VersionReport = StatusReport & {
  packageJsonFiles: string[];
  changelogFiles: string[];
  flowStateFiles: string[];
  removedChangesetFiles: string[];
};

/**
 * Parse the whole of `version --json` stdout. Throws if anything but one JSON
 * document is on it.
 */
export function parseVersionReport(stdout: string): VersionReport {
  return JSON.parse(stdout) as VersionReport;
}
