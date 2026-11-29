/**
 * The `status --json` contract as the e2e suite sees it. Declared here rather
 * than imported because the CLI package exports no types — and asserting
 * against an independent copy is the point of a contract test.
 */
export type StatusReport = {
  hasReleases: boolean;
  branch: string;
  flows: {
    name: string;
    type: 'stable' | 'prerelease';
    stage: string | null;
    prereleaseTag: string | null;
    pendingChangesets: {
      file: string;
      packages: string[];
      bumpType?: string;
      changelogCategoryLabel?: string;
      excludeFromChangelog: boolean;
      message: string;
    }[];
    packagesToRelease: {
      name: string;
      currentVersion: string;
      newVersion: string;
      bumpType: string;
      reasons: string[];
      changesetFiles: string[];
    }[];
  }[];
};

/**
 * Parse the whole of `status --json` stdout. Throws if anything but one JSON
 * document is on it.
 */
export function parseStatusReport(stdout: string): StatusReport {
  return JSON.parse(stdout) as StatusReport;
}
