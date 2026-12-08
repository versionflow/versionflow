export type ReleasePrInputs = {
  token: string;
  baseBranch: string;
  branch: string;
  flows: string[] | undefined;
  freeze: boolean;
  draft: boolean;
  cut: string | undefined;
  cli: string;
  title: string;
  commitMessage: string;
  bodyHeader: string | undefined;
  bodyFooter: string | undefined;
  labels: string[];
};
