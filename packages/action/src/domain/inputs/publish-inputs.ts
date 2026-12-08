export type PublishInputs = {
  token: string;
  baseBranch: string;
  branch: string;
  flows: string[] | undefined;
  cli: string;
  publishFrom: 'merge-commit' | 'release-commit';
  pushTags: boolean;
};
