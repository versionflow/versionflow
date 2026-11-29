/** The flags of `versionflow changeset`, as typed and as named in errors. */
export const CHANGESET_OPTION = {
  packages: '--packages',
  message: '--message',
  preset: '--preset',
  bump: '--bump',
  label: '--label',
  excludeFromChangelog: '--exclude-from-changelog',
  json: '--json',
} as const;
