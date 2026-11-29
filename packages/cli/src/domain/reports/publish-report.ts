import type { GitTagResult } from '../../shared/types/git-tags.js';

type PublishReportOutcome =
  | 'published'
  | 'failed'
  | 'skipped'
  | 'pending'
  | 'alreadyPublished';

/**
 * The `publish --report-file` document. A public contract: additions are
 * non-breaking, renames and removals are breaking.
 */
export type PublishReport = {
  dryRun: boolean;
  cancelled: boolean;
  branch: string;
  success: boolean;
  packages: PublishReportPackage[];
  /**
   * The local git tags of the run. Present on every `publish` report, empty
   * when no tag applies or the run was cancelled. Omitted on `publish-snapshot`
   * reports, which never tag.
   */
  gitTags?: PublishReportGitTag[];
};

/** A git tag of the run, with the fields and outcomes of `GitTagResult`. */
export type PublishReportGitTag = GitTagResult;

export type PublishReportPackage = {
  name: string;
  flow: string;
  version: string;
  /** Omitted on `alreadyPublished`. */
  tag?: string;
  /** Omitted on `alreadyPublished`. */
  registry?: string;
  outcome: PublishReportOutcome;
  /** Present only on `failed`. */
  error?: string;
};
