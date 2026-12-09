export type ReleasePrResult = {
  /** `undefined` when the run failed before it could decide. */
  state:
    | 'created'
    | 'updated'
    | 'unchanged'
    | 'frozen'
    | 'closed'
    | 'none'
    | 'superseded'
    | undefined;
  failed: boolean;
  messages: string[];
  /** What a CLI run that failed printed, for the job summary. */
  cliOutput: string | undefined;
  /** The release pull request, when one is open after the run. */
  pullRequest: { number: number; url: string } | undefined;
  /** The head of the pull request, when the run wrote or checked it. */
  headSha: string | undefined;
  /** The cut of `headSha`; `undefined` when that is not a release commit. */
  cutSha: string | undefined;
  /** Whether the CLI produced a release; `false` when it did not run. */
  hasReleases: boolean;
  packages: {
    name: string;
    flow: string;
    currentVersion: string;
    newVersion: string;
  }[];
};
