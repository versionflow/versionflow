export type MergedPullRequest = {
  number: number;
  headSha: string;
  headRef: string;
  baseRef: string;
  mergeCommitSha: string;
  sameRepository: boolean;
};
