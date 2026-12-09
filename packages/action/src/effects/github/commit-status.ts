export type CommitStatus = {
  state: 'success' | 'failure';
  context: string;
  description: string;
};
