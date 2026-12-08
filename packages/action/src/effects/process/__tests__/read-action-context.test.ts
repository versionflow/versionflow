import { afterEach, describe, expect, it, vi } from 'vitest';
import { readActionContext } from '../read-action-context.js';

const VARIABLES = {
  GITHUB_EVENT_NAME: 'push',
  GITHUB_REPOSITORY: 'acme/widgets',
  GITHUB_SERVER_URL: 'https://github.test',
  GITHUB_API_URL: 'https://api.github.test',
  GITHUB_GRAPHQL_URL: 'https://api.github.test/graphql',
  GITHUB_REF: 'refs/heads/main',
  GITHUB_REF_NAME: 'main',
  GITHUB_REF_TYPE: 'branch',
  GITHUB_WORKSPACE: '/workspace',
  GITHUB_EVENT_PATH: '/runner/event.json',
  GITHUB_OUTPUT: '/runner/output',
  GITHUB_STEP_SUMMARY: '/runner/summary',
  RUNNER_TEMP: '/runner/temp',
};

describe('readActionContext', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('reads each value from its variable', () => {
    for (const [name, value] of Object.entries(VARIABLES)) {
      vi.stubEnv(name, value);
    }

    expect(readActionContext()).toEqual({
      eventName: 'push',
      repository: 'acme/widgets',
      serverUrl: 'https://github.test',
      apiUrl: 'https://api.github.test',
      graphqlUrl: 'https://api.github.test/graphql',
      refName: 'main',
      refType: 'branch',
      workspace: '/workspace',
      temporaryDirectory: '/runner/temp',
      eventPath: '/runner/event.json',
      outputPath: '/runner/output',
      summaryPath: '/runner/summary',
    });
  });

  it('gives an empty string for an unset variable', () => {
    for (const name of Object.keys(VARIABLES)) vi.stubEnv(name, undefined);

    expect(Object.values(readActionContext())).toEqual(
      Array.from({ length: 12 }, () => ''),
    );
  });
});
