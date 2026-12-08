import { z } from 'zod';
import type { ParseResult } from '../../shared/types/parse-result.js';
import type { PublishEvent } from '../../shared/types/publish-event.js';

const repositorySchema = z.object({ full_name: z.string() });

const payloadSchema = z.object({
  action: z.string(),
  pull_request: z.object({
    merged: z.boolean(),
    number: z.number(),
    merge_commit_sha: z.string().nullable(),
    head: z.object({
      ref: z.string(),
      sha: z.string(),
      // GitHub sends `null` once the fork is deleted.
      repo: repositorySchema.nullable(),
    }),
    base: z.object({ ref: z.string(), repo: repositorySchema }),
  }),
});

/**
 * Reads the event that started a publish run, or lists what is wrong with its
 * payload. Only `pull_request_target` needs the payload.
 */
export function parsePublishEvent(
  eventName: string,
  payload: unknown,
): ParseResult<PublishEvent> {
  if (eventName === 'push' || eventName === 'workflow_dispatch') {
    return { ok: true, value: { name: eventName } };
  }
  if (eventName !== 'pull_request_target') {
    return { ok: true, value: { name: 'other', eventName } };
  }

  const result = payloadSchema.safeParse(payload);
  if (!result.success) {
    return {
      ok: false,
      problems: result.error.issues.map(
        (issue) =>
          `The event payload is not valid: ${issue.path.join('.')}: ${issue.message}`,
      ),
    };
  }
  const { action, pull_request: pull } = result.data;
  return {
    ok: true,
    value: {
      name: eventName,
      action,
      merged: pull.merged,
      number: pull.number,
      headRef: pull.head.ref,
      headSha: pull.head.sha,
      baseRef: pull.base.ref,
      mergeCommitSha: pull.merge_commit_sha ?? undefined,
      sameRepository: pull.head.repo?.full_name === pull.base.repo.full_name,
    },
  };
}
