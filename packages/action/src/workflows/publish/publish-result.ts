export type PublishResult = {
  failed: boolean;
  messages: string[];
  /** What a CLI run that failed printed, for the job summary. */
  cliOutput: string | undefined;
  /** Whether this run published a package, also when it failed later. */
  published: boolean;
  publishedPackages: {
    name: string;
    version: string;
    tag: string | undefined;
    flow: string;
  }[];
  /** The created tags that are on the remote after the run. */
  pushedTags: string[];
  /** The commit the CLI ran on; `undefined` when it did not run. */
  publishedCommit: string | undefined;
  /** The head of the release pull request, when that is known. */
  releaseCommit: string | undefined;
  /** The only parent of `releaseCommit`. */
  cutCommit: string | undefined;
  /** Whether the release commit and the merge commit hold the same files. */
  treesMatch: boolean | undefined;
  pullRequestNumber: number | undefined;
  /** The report the CLI wrote, when it could be read. */
  reportFile: string | undefined;
};
