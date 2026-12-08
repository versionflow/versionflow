export type ActionContext = {
  eventName: string;
  repository: string;
  serverUrl: string;
  apiUrl: string;
  graphqlUrl: string;
  refName: string;
  refType: string;
  sha: string;
  workspace: string;
  eventPath: string;
  outputPath: string;
  summaryPath: string;
};
