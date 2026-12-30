export type OutputReleaseResult = {
  failed: boolean;
  /** `undefined` when the run failed before a state was known. */
  state: 'release' | 'released' | 'skip' | undefined;
  version: string;
  /** The commit of the source tag, when the run resolved it. */
  sourceCommit: string | undefined;
  messages: string[];
  warnings: string[];
};
