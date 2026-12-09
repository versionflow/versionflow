export type PullRequest = {
  number: number;
  nodeId: string;
  url: string;
  draft: boolean;
  headSha: string;
  title: string;
  body: string;
  labels: string[];
};
