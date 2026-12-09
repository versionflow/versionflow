export type ReleasePrBodyInput = {
  header: string | undefined;
  footer: string | undefined;
  cut: string;
  /** `undefined` when there is no earlier release to compare with. */
  compareUrl: string | undefined;
  behindCount: number;
  baseBranch: string;
  packages: { name: string; currentVersion: string; newVersion: string }[];
  changelog: {
    package: string;
    version: string;
    entries: { label: string; message: string }[];
  }[];
  /** `undefined` when there is no earlier release, so no range. */
  commitsWithoutChangeset: { sha: string; subject: string }[] | undefined;
  /** Length of the text the description keeps outside the region; 0 for a new pull request. */
  reservedLength: number;
};
