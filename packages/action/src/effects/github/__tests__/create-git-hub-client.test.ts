import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createGitHubClient } from '../create-git-hub-client.js';

const TOKEN = 'secret-token-123';

const API_PULL = {
  number: 7,
  node_id: 'PR_node7',
  html_url: 'https://github.com/o/r/pull/7',
  draft: true,
  head: {
    sha: 'headsha',
    ref: 'versionflow-release/main',
    repo: { full_name: 'o/r' },
  },
  base: { ref: 'main' },
  title: 'Release main',
  body: null,
  labels: [{ name: 'release' }],
  merged_at: null,
  merge_commit_sha: null,
};

const PULL = {
  number: 7,
  nodeId: 'PR_node7',
  url: 'https://github.com/o/r/pull/7',
  draft: true,
  headSha: 'headsha',
  title: 'Release main',
  body: '',
  labels: ['release'],
};

const API_MERGED = {
  ...API_PULL,
  number: 5,
  merged_at: '2026-01-02T00:00:00Z',
  merge_commit_sha: 'mergesha',
};

const MERGED = {
  number: 5,
  headSha: 'headsha',
  headRef: 'versionflow-release/main',
  baseRef: 'main',
  mergeCommitSha: 'mergesha',
  sameRepository: true,
};

const REQUESTS: {
  method: string;
  url: string;
  authorization: string | undefined;
  apiVersion: string | string[] | undefined;
  body: unknown;
}[] = [];
const responses = new Map<string, { status?: number; body: unknown }>();

const server = createServer((request, response) => {
  const chunks: Buffer[] = [];
  request.on('data', (chunk: Buffer) => chunks.push(chunk));
  request.on('end', () => {
    const text = Buffer.concat(chunks).toString('utf-8');
    REQUESTS.push({
      method: request.method ?? '',
      url: request.url ?? '',
      authorization: request.headers.authorization,
      apiVersion: request.headers['x-github-api-version'],
      body: text === '' ? undefined : (JSON.parse(text) as unknown),
    });
    const pathname = (request.url ?? '').split('?')[0] ?? '';
    const answer = responses.get(`${request.method ?? ''} ${pathname}`) ?? {
      status: 404,
      body: { message: 'Not Found' },
    };
    response.writeHead(answer.status ?? 200, {
      'content-type': 'application/json',
    });
    response.end(JSON.stringify(answer.body));
  });
});

const options = {
  token: TOKEN,
  apiUrl: '',
  graphqlUrl: '',
  repository: 'o/r',
  retryDelayMs: 1,
};

describe('createGitHubClient', () => {
  beforeEach(async () => {
    REQUESTS.length = 0;
    responses.clear();
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;
    options.apiUrl = `http://127.0.0.1:${String(port)}`;
    options.graphqlUrl = `http://127.0.0.1:${String(port)}/graphql`;
  });

  afterEach(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  it('finds the open pull request of a branch, with token and API version', async () => {
    responses.set('GET /repos/o/r/pulls', { body: [API_PULL] });

    const found = await createGitHubClient(options).findOpenPullRequest({
      head: 'versionflow-release/main',
      base: 'main',
    });

    expect(found).toEqual(PULL);
    expect(REQUESTS).toEqual([
      {
        method: 'GET',
        url: '/repos/o/r/pulls?state=open&head=o%3Aversionflow-release%2Fmain&base=main',
        authorization: 'Bearer secret-token-123',
        apiVersion: '2022-11-28',
        body: undefined,
      },
    ]);
  });

  it('returns undefined when no pull request is open', async () => {
    responses.set('GET /repos/o/r/pulls', { body: [] });

    await expect(
      createGitHubClient(options).findOpenPullRequest({
        head: 'b',
        base: 'main',
      }),
    ).resolves.toBeUndefined();
  });

  it('finds the latest merged one among the recently updated closed pull requests', async () => {
    responses.set('GET /repos/o/r/pulls', {
      body: [
        API_PULL,
        { ...API_MERGED, number: 3, merged_at: '2026-01-01T00:00:00Z' },
        {
          ...API_MERGED,
          number: 9,
          merged_at: '2026-03-01T00:00:00Z',
          merge_commit_sha: null,
        },
        API_MERGED,
      ],
    });

    const found = await createGitHubClient(options).findNewestMergedPullRequest(
      { head: 'versionflow-release/main', base: 'main' },
    );

    expect(found).toEqual(MERGED);
  });

  it('asks for the recently updated closed pull requests of the branches', async () => {
    responses.set('GET /repos/o/r/pulls', {
      body: [API_PULL, API_MERGED, { ...API_MERGED, number: 3 }],
    });

    const found = await createGitHubClient(options).findNewestMergedPullRequest(
      { head: 'versionflow-release/main', base: 'main' },
    );

    expect(found).toEqual(MERGED);
    expect(REQUESTS[0]?.url).toBe(
      '/repos/o/r/pulls?state=closed&sort=updated&direction=desc&per_page=30&head=o%3Aversionflow-release%2Fmain&base=main',
    );
  });

  it('marks a pull request from a fork or a deleted repository as another repository', async () => {
    responses.set('GET /repos/o/r/pulls', {
      body: [{ ...API_MERGED, head: { ...API_MERGED.head, repo: null } }],
    });

    const found = await createGitHubClient(options).findNewestMergedPullRequest(
      { head: 'versionflow-release/main', base: 'main' },
    );

    expect(found?.sameRepository).toBe(false);
  });

  it.each(['headsha', 'mergesha'])(
    'finds the merged pull request of commit %s',
    async (sha) => {
      responses.set(`GET /repos/o/r/commits/${sha}/pulls`, {
        body: [
          {
            ...API_MERGED,
            number: 4,
            head: { ...API_MERGED.head, sha: 'other' },
            merge_commit_sha: 'other',
          },
          API_MERGED,
        ],
      });

      await expect(
        createGitHubClient(options).findMergedPullRequestForCommit(sha),
      ).resolves.toEqual(MERGED);
      expect(REQUESTS.map(({ method, url }) => `${method} ${url}`)).toEqual([
        `GET /repos/o/r/commits/${sha}/pulls`,
      ]);
    },
  );

  it('asks three times for a commit with no pull request', async () => {
    responses.set('GET /repos/o/r/commits/abc/pulls', { body: [] });

    await expect(
      createGitHubClient(options).findMergedPullRequestForCommit('abc'),
    ).resolves.toBeUndefined();
    expect(REQUESTS).toHaveLength(3);
  });

  it('reads a commit message', async () => {
    responses.set('GET /repos/o/r/commits/abc', {
      body: { commit: { message: 'Release main\n\nCut: abc' } },
    });

    await expect(
      createGitHubClient(options).getCommitMessage('abc'),
    ).resolves.toBe('Release main\n\nCut: abc');
  });

  it.each([404, 422])(
    'returns no commit message when the API answers %i',
    async (status) => {
      responses.set('GET /repos/o/r/commits/abc', {
        status,
        body: { message: 'No commit found' },
      });

      await expect(
        createGitHubClient(options).getCommitMessage('abc'),
      ).resolves.toBeUndefined();
    },
  );

  it('creates a pull request', async () => {
    responses.set('POST /repos/o/r/pulls', { status: 201, body: API_PULL });
    const input = {
      head: 'versionflow-release/main',
      base: 'main',
      title: 'Release main',
      body: 'text',
      draft: true,
    };

    await expect(
      createGitHubClient(options).createPullRequest(input),
    ).resolves.toEqual(PULL);
    expect(REQUESTS[0]?.body).toEqual(input);
  });

  it('updates the title and body', async () => {
    responses.set('PATCH /repos/o/r/pulls/7', { body: API_PULL });

    await createGitHubClient(options).updatePullRequest(7, {
      title: 't',
      body: 'b',
    });

    expect(REQUESTS[0]).toMatchObject({
      method: 'PATCH',
      url: '/repos/o/r/pulls/7',
      body: { title: 't', body: 'b' },
    });
  });

  it('marks a draft ready through GraphQL', async () => {
    responses.set('POST /graphql', { body: { data: {} } });

    await createGitHubClient(options).markReadyForReview('PR_node7');

    expect(REQUESTS[0]).toMatchObject({
      method: 'POST',
      url: '/graphql',
      authorization: 'Bearer secret-token-123',
      body: {
        query:
          'mutation($pullRequestId: ID!) { markPullRequestReadyForReview(input: { pullRequestId: $pullRequestId }) { clientMutationId } }',
        variables: { pullRequestId: 'PR_node7' },
      },
    });
  });

  it('rejects when GraphQL answers with errors', async () => {
    responses.set('POST /graphql', {
      body: { errors: [{ message: 'Resource not accessible' }] },
    });

    await expect(
      createGitHubClient(options).markReadyForReview('PR_node7'),
    ).rejects.toThrow(
      'GitHub API 200 on POST /graphql: Resource not accessible',
    );
  });

  it('comments before it closes a pull request', async () => {
    responses.set('POST /repos/o/r/issues/7/comments', {
      status: 201,
      body: {},
    });
    responses.set('PATCH /repos/o/r/pulls/7', { body: API_PULL });

    await createGitHubClient(options).closePullRequest(7, 'Nothing to release');

    expect(
      REQUESTS.map(({ method, url, body }) => ({ method, url, body })),
    ).toEqual([
      {
        method: 'POST',
        url: '/repos/o/r/issues/7/comments',
        body: { body: 'Nothing to release' },
      },
      {
        method: 'PATCH',
        url: '/repos/o/r/pulls/7',
        body: { state: 'closed' },
      },
    ]);
  });

  it('adds labels', async () => {
    responses.set('POST /repos/o/r/issues/7/labels', { body: [] });

    await createGitHubClient(options).addLabels(7, ['a', 'b']);

    expect(REQUESTS[0]).toMatchObject({
      method: 'POST',
      url: '/repos/o/r/issues/7/labels',
      body: { labels: ['a', 'b'] },
    });
  });

  it('sets a commit status with the description cut to 140 characters', async () => {
    responses.set('POST /repos/o/r/statuses/abc', { status: 201, body: {} });

    await createGitHubClient(options).setCommitStatus('abc', {
      state: 'failure',
      context: 'versionflow/release-pr',
      description: 'x'.repeat(150),
    });

    expect(REQUESTS[0]).toMatchObject({
      method: 'POST',
      url: '/repos/o/r/statuses/abc',
      body: {
        state: 'failure',
        context: 'versionflow/release-pr',
        description: 'x'.repeat(140),
      },
    });
  });

  it('rejects with the status, request and API message, without the token', async () => {
    responses.set('POST /repos/o/r/pulls', {
      status: 422,
      body: { message: 'Validation Failed' },
    });

    const error: unknown = await createGitHubClient(options)
      .createPullRequest({
        head: 'h',
        base: 'main',
        title: 't',
        body: 'b',
        draft: false,
      })
      .catch((caught: unknown) => caught);

    expect(error).toEqual(
      new Error('GitHub API 422 on POST /repos/o/r/pulls: Validation Failed'),
    );
    expect(String(error)).not.toContain(TOKEN);
  });

  it('sends nothing for a token a header cannot carry, and does not quote it', async () => {
    const client = createGitHubClient({ ...options, token: 'abc\ndef' });

    await expect(client.getCommitMessage('abc')).rejects.toEqual(
      new Error(
        'The GitHub token holds a space, a line break or another character a token cannot contain',
      ),
    );
    expect(REQUESTS).toEqual([]);
  });
});
