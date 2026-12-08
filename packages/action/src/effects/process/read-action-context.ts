import type { ActionContext } from '../../shared/types/action-context.js';

/** Reads the runner's `GITHUB_*` variables; an unset one is `''`. */
export function readActionContext(): ActionContext {
  return {
    eventName: process.env['GITHUB_EVENT_NAME'] ?? '',
    repository: process.env['GITHUB_REPOSITORY'] ?? '',
    serverUrl: process.env['GITHUB_SERVER_URL'] ?? '',
    apiUrl: process.env['GITHUB_API_URL'] ?? '',
    graphqlUrl: process.env['GITHUB_GRAPHQL_URL'] ?? '',
    refName: process.env['GITHUB_REF_NAME'] ?? '',
    refType: process.env['GITHUB_REF_TYPE'] ?? '',
    sha: process.env['GITHUB_SHA'] ?? '',
    workspace: process.env['GITHUB_WORKSPACE'] ?? '',
    eventPath: process.env['GITHUB_EVENT_PATH'] ?? '',
    outputPath: process.env['GITHUB_OUTPUT'] ?? '',
    summaryPath: process.env['GITHUB_STEP_SUMMARY'] ?? '',
  };
}
