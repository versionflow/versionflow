import type { ActionContext } from './action-context.js';

/** Reads the runner's `GITHUB_*` and `RUNNER_TEMP` variables; an unset one is `''`. */
export function readActionContext(): ActionContext {
  return {
    eventName: process.env['GITHUB_EVENT_NAME'] ?? '',
    repository: process.env['GITHUB_REPOSITORY'] ?? '',
    serverUrl: process.env['GITHUB_SERVER_URL'] ?? '',
    apiUrl: process.env['GITHUB_API_URL'] ?? '',
    graphqlUrl: process.env['GITHUB_GRAPHQL_URL'] ?? '',
    refName: process.env['GITHUB_REF_NAME'] ?? '',
    refType: process.env['GITHUB_REF_TYPE'] ?? '',
    workspace: process.env['GITHUB_WORKSPACE'] ?? '',
    temporaryDirectory: process.env['RUNNER_TEMP'] ?? '',
    eventPath: process.env['GITHUB_EVENT_PATH'] ?? '',
    outputPath: process.env['GITHUB_OUTPUT'] ?? '',
    summaryPath: process.env['GITHUB_STEP_SUMMARY'] ?? '',
  };
}
