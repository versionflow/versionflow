/** The flags of `versionflow publish-snapshot`, as typed and as named in errors. */
export const PUBLISH_SNAPSHOT_OPTION = {
  packages: '--packages',
  registry: '--registry',
  tag: '--tag',
  yes: '--yes',
  dryRun: '--dry-run',
  reportFile: '--report-file',
} as const;
