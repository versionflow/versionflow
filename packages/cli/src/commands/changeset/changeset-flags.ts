/**
 * Commander's parsed options for `changeset`. Raw: nothing here has been
 * validated yet — see `resolveChangesetFlags`.
 */
export type ChangesetFlags = {
  packages?: string[];
  message?: string;
  preset?: string;
  bump?: string;
  label?: string;
  excludeFromChangelog?: boolean;
  json?: boolean;
};
