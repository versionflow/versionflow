export type StalenessInput = {
  /** Changeset files that existed at the cut in a flow directory the release commit touched. */
  changesets: { path: string; atCut: string; atTip: string | undefined }[];
  /** `version` of every package.json whose version the release commit changed. */
  versions: { path: string; atCut: string; atTip: string | undefined }[];
  /** Flow state files the release commit wrote. */
  flowStates: {
    path: string;
    atCut: string | undefined;
    atTip: string | undefined;
  }[];
};
