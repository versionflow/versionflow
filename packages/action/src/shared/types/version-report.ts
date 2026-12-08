/** What the action reads from the `version --json` document. */
export type VersionReport = {
  hasReleases: boolean;
  flows: {
    name: string;
    pendingChangesets: {
      file: string;
      packages: string[];
      changelogCategoryLabel?: string;
      excludeFromChangelog: boolean;
      message: string;
    }[];
    packagesToRelease: {
      name: string;
      currentVersion: string;
      newVersion: string;
    }[];
  }[];
  packageJsonFiles: string[];
  changelogFiles: string[];
  flowStateFiles: string[];
  removedChangesetFiles: string[];
};
