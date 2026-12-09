import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';

import type { GitHubClient } from '../../shared/types/github-client.js';
import type { MergedPullRequest } from '../../shared/types/merged-pull-request.js';
import type { PullRequest } from '../../shared/types/pull-request.js';

const API_VERSION = '2022-11-28';
const STATUS_DESCRIPTION_LIMIT = 140;
const COMMIT_LOOKUP_ATTEMPTS = 3;
const COMMIT_LOOKUP_DELAY_MS = 2000;
/** Visible ASCII only. */
const TOKEN_PATTERN = /^[\x21-\x7e]+$/;
const MARK_READY_MUTATION =
  'mutation($pullRequestId: ID!) { markPullRequestReadyForReview(input: { pullRequestId: $pullRequestId }) { clientMutationId } }';

const pullSchema = z.object({
  number: z.number(),
  node_id: z.string(),
  html_url: z.string(),
  draft: z.boolean(),
  title: z.string(),
  body: z.string().nullable(),
  labels: z.array(z.object({ name: z.string() })),
  head: z.object({ sha: z.string() }),
});

const closedPullSchema = z.object({
  number: z.number(),
  head: z.object({
    sha: z.string(),
    ref: z.string(),
    repo: z.object({ full_name: z.string() }).nullable(),
  }),
  base: z.object({ ref: z.string() }),
  merged_at: z.string().nullable(),
  merge_commit_sha: z.string().nullable(),
});

const commitSchema = z.object({ commit: z.object({ message: z.string() }) });

const errorSchema = z.object({ message: z.string() });

const graphqlSchema = z.object({
  errors: z.array(errorSchema).optional(),
});

type ClosedPull = z.infer<typeof closedPullSchema>;

export function createGitHubClient(input: {
  token: string;
  apiUrl: string;
  graphqlUrl: string;
  repository: string;
  retryDelayMs?: number;
}): GitHubClient {
  const {
    token,
    apiUrl,
    graphqlUrl,
    repository,
    retryDelayMs = COMMIT_LOOKUP_DELAY_MS,
  } = input;
  const repositoryPath = `/repos/${repository}`;
  const owner = repository.split('/')[0] ?? '';

  const send = async (
    method: string,
    url: string,
    body?: unknown,
  ): Promise<{ status: number; ok: boolean; data: unknown }> => {
    // fetch quotes a header value it rejects, so such a token never reaches it.
    if (!TOKEN_PATTERN.test(token)) {
      throw new Error(
        'The GitHub token holds a space, a line break or another character a token cannot contain',
      );
    }
    const response = await fetch(url, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': API_VERSION,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return {
      status: response.status,
      ok: response.ok,
      data: parseJson(await response.text()),
    };
  };

  const request = async (
    method: string,
    path: string,
    body?: unknown,
    query?: Record<string, string>,
  ): Promise<unknown> => {
    const search = query ? `?${new URLSearchParams(query).toString()}` : '';
    const response = await send(method, `${apiUrl}${path}${search}`, body);
    if (!response.ok) {
      throw apiError(response, method, path);
    }
    return response.data;
  };

  const listPulls = (
    query: Record<string, string>,
    { head, base }: { head: string; base: string },
  ) =>
    request('GET', `${repositoryPath}/pulls`, undefined, {
      ...query,
      head: `${owner}:${head}`,
      base,
    });

  const toMerged = (pull: ClosedPull): MergedPullRequest | undefined =>
    pull.merged_at === null || pull.merge_commit_sha === null
      ? undefined
      : {
          number: pull.number,
          headSha: pull.head.sha,
          headRef: pull.head.ref,
          baseRef: pull.base.ref,
          mergeCommitSha: pull.merge_commit_sha,
          sameRepository: pull.head.repo?.full_name === repository,
        };

  return {
    async findOpenPullRequest(branches) {
      const data = await listPulls({ state: 'open' }, branches);
      const [pull] = z.array(pullSchema).parse(data);
      return pull && toPullRequest(pull);
    },

    async findNewestMergedPullRequest(branches) {
      const data = await listPulls(
        {
          state: 'closed',
          sort: 'updated',
          direction: 'desc',
          per_page: '30',
        },
        branches,
      );
      const latest = z
        .array(closedPullSchema)
        .parse(data)
        .filter((pull) => toMerged(pull) !== undefined)
        .reduce<ClosedPull | undefined>(
          (found, pull) =>
            found === undefined ||
            Date.parse(pull.merged_at ?? '') > Date.parse(found.merged_at ?? '')
              ? pull
              : found,
          undefined,
        );
      return latest && toMerged(latest);
    },

    async findMergedPullRequestForCommit(sha) {
      for (let attempt = 1; attempt <= COMMIT_LOOKUP_ATTEMPTS; attempt += 1) {
        const data = await request(
          'GET',
          `${repositoryPath}/commits/${sha}/pulls`,
        );
        const merged = z
          .array(closedPullSchema)
          .parse(data)
          .filter(
            (pull) => pull.head.sha === sha || pull.merge_commit_sha === sha,
          )
          .map(toMerged)
          .find((pull) => pull !== undefined);
        if (merged) {
          return merged;
        }
        if (attempt < COMMIT_LOOKUP_ATTEMPTS) {
          await delay(retryDelayMs);
        }
      }
      return undefined;
    },

    async getCommitMessage(sha) {
      const path = `${repositoryPath}/commits/${sha}`;
      const response = await send('GET', `${apiUrl}${path}`);
      // The API answers 422 for a sha it cannot resolve.
      if (response.status === 404 || response.status === 422) {
        return undefined;
      }
      if (!response.ok) {
        throw apiError(response, 'GET', path);
      }
      return commitSchema.parse(response.data).commit.message;
    },

    async createPullRequest(pull) {
      const data = await request('POST', `${repositoryPath}/pulls`, pull);
      return toPullRequest(pullSchema.parse(data));
    },

    async updatePullRequest(number, changes) {
      await request(
        'PATCH',
        `${repositoryPath}/pulls/${String(number)}`,
        changes,
      );
    },

    async markReadyForReview(nodeId) {
      const name = new URL(graphqlUrl).pathname;
      const response = await send('POST', graphqlUrl, {
        query: MARK_READY_MUTATION,
        variables: { pullRequestId: nodeId },
      });
      if (!response.ok) {
        throw apiError(response, 'POST', name);
      }
      const { errors } = graphqlSchema.parse(response.data);
      if (errors?.[0]) {
        throw apiError({ ...response, data: errors[0] }, 'POST', name);
      }
    },

    async closePullRequest(number, comment) {
      await request(
        'POST',
        `${repositoryPath}/issues/${String(number)}/comments`,
        { body: comment },
      );
      await request('PATCH', `${repositoryPath}/pulls/${String(number)}`, {
        state: 'closed',
      });
    },

    async addLabels(number, labels) {
      await request(
        'POST',
        `${repositoryPath}/issues/${String(number)}/labels`,
        { labels },
      );
    },

    async setCommitStatus(sha, status) {
      await request('POST', `${repositoryPath}/statuses/${sha}`, {
        ...status,
        description: status.description.slice(0, STATUS_DESCRIPTION_LIMIT),
      });
    },
  };
}

function toPullRequest(pull: z.infer<typeof pullSchema>): PullRequest {
  return {
    number: pull.number,
    nodeId: pull.node_id,
    url: pull.html_url,
    draft: pull.draft,
    headSha: pull.head.sha,
    title: pull.title,
    body: pull.body ?? '',
    labels: pull.labels.map((label) => label.name),
  };
}

/** The body as JSON, or `undefined` when it is not JSON (a proxy's error page). */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function apiError(
  response: { status: number; data: unknown },
  method: string,
  path: string,
): Error {
  const parsed = errorSchema.safeParse(response.data);
  const message = parsed.success ? parsed.data.message : 'no error message';
  return new Error(
    `GitHub API ${String(response.status)} on ${method} ${path}: ${message}`,
  );
}
