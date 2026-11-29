type GitTagIdentity = {
  /** The tag name, `<package name>@<version>`. */
  name: string;
  package: string;
  flow: string;
  version: string;
  /**
   * The commit this run tags: HEAD when tagging started. Empty only when HEAD
   * could not be resolved, and then `outcome` is `failed`.
   */
  commit: string;
};

/**
 * A package version `publish` should have a git tag for.
 *
 * `published` versions were pushed to the registry by this run (or would be,
 * in a dry run). `catchUp` versions were already on the registry, or are
 * private, and only get a tag when none exists yet.
 */
export type GitTagCandidate = {
  flow: string;
  packageName: string;
  version: string;
  reason: 'published' | 'catchUp';
};

/**
 * What happened to one tag of a publish run:
 *
 * - `created`: this run created the tag.
 * - `pending`: the tag would be created; a dry run creates nothing.
 * - `alreadyExists`: the tag exists and is left as it is.
 * - `conflict`: the tag exists on another commit than the one this run
 *   published from. It is left untouched and reported as a warning.
 * - `failed`: creating the tag failed.
 */
export type GitTagResult = GitTagIdentity &
  (
    | { outcome: 'created' | 'pending' }
    | {
        outcome: 'alreadyExists' | 'conflict';
        /** The commit the existing tag points at. */
        existingCommit: string;
      }
    | { outcome: 'failed'; error: string }
  );
