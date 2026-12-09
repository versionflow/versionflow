export type ActionContext = {
  eventName: string;
  repository: string;
  serverUrl: string;
  apiUrl: string;
  graphqlUrl: string;
  refName: string;
  refType: string;
  workspace: string;
  temporaryDirectory: string;
  eventPath: string;
  outputPath: string;
  summaryPath: string;
};
