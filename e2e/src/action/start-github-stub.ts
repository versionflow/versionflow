import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

type StubRequest = { method: string; path: string; body: unknown };

type StubPullRequest = {
  number: number;
  node_id: string;
  html_url: string;
  draft: boolean;
  state: string;
  title: string;
  body: string | null;
  labels: { name: string }[];
  head: { ref: string; sha: string };
  base: { ref: string };
};

/**
 * Starts a GitHub API on 127.0.0.1 that keeps pull requests in memory and
 * records every request. It knows no commit and no merged pull request, and
 * does not know the sha of a branch: every head sha is forty zeros. A request
 * it does not implement is answered with 404.
 */
export async function startGitHubStub(): Promise<{
  url: string;
  requests: StubRequest[];
  pullRequests: unknown[];
  stop(): Promise<void>;
}> {
  const requests: StubRequest[] = [];
  const pullRequests: StubPullRequest[] = [];

  const answer = (
    { method, path, body }: StubRequest,
    query: URLSearchParams,
  ): { status: number; data: unknown } => {
    const [, area, id, action] =
      /^\/repos\/[^/]+\/[^/]+\/([^/]+)(?:\/([^/]+))?(?:\/([^/]+))?$/.exec(
        path,
      ) ?? [];
    const found = pullRequests.find((pull) => String(pull.number) === id);

    if (method === 'GET' && area === 'pulls' && id === undefined) {
      const head = query.get('head')?.split(':')[1];
      return {
        status: 200,
        data: pullRequests.filter(
          (pull) =>
            pull.state === query.get('state') &&
            pull.head.ref === head &&
            pull.base.ref === query.get('base'),
        ),
      };
    }
    if (method === 'POST' && area === 'pulls' && id === undefined) {
      const created = body as {
        head: string;
        base: string;
        title: string;
        body: string;
        draft: boolean;
      };
      const number = pullRequests.length + 1;
      const pull = {
        number,
        node_id: `PR_${String(number)}`,
        html_url: `https://github.test/acme/widgets/pull/${String(number)}`,
        draft: created.draft,
        state: 'open',
        title: created.title,
        body: created.body,
        labels: [],
        head: { ref: created.head, sha: '0'.repeat(40) },
        base: { ref: created.base },
      };
      pullRequests.push(pull);
      return { status: 201, data: pull };
    }
    if (method === 'PATCH' && area === 'pulls' && found) {
      Object.assign(found, body);
      return { status: 200, data: found };
    }
    if (method === 'GET' && area === 'commits') {
      return action === 'pulls'
        ? { status: 200, data: [] }
        : { status: 404, data: { message: 'Not Found' } };
    }
    if (method === 'POST' && area === 'issues' && found) {
      if (action === 'labels') {
        const { labels } = body as { labels: string[] };
        found.labels.push(...labels.map((name) => ({ name })));
      }
      return { status: 201, data: {} };
    }
    if (method === 'POST' && area === 'statuses') {
      return { status: 201, data: {} };
    }
    if (method === 'POST' && path === '/graphql') {
      return { status: 200, data: { data: {} } };
    }
    return { status: 404, data: { message: 'Not Found' } };
  };

  const server = createServer((request, response) => {
    let text = '';
    request.on('data', (chunk: Buffer) => (text += chunk.toString()));
    request.on('end', () => {
      const url = new URL(request.url ?? '/', 'http://127.0.0.1');
      const received = {
        method: request.method ?? 'GET',
        path: url.pathname,
        body: text === '' ? undefined : (JSON.parse(text) as unknown),
      };
      requests.push(received);
      const { status, data } = answer(received, url.searchParams);
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(data));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${String(port)}`,
    requests,
    pullRequests,
    stop: () =>
      new Promise((resolve) => {
        server.close(() => {
          resolve();
        });
        server.closeAllConnections();
      }),
  };
}
