import type { CommonProblem } from './common-problem.js';
import type { FlowState } from '../schemas/index.js';
import { getFriendlyIssueMessage } from './get-friendly-issue-message.js';
import { flowStateSchema } from '../schemas/index.js';

/**
 * Checks an already-parsed flow state. Returns its problems, or the flow state
 * as the schema outputs it.
 */
export function checkFlowState(
  rawFlowState: unknown,
): { problems: CommonProblem[] } | { flowState: FlowState } {
  const result = flowStateSchema.safeParse(rawFlowState, {
    error: getFriendlyIssueMessage,
  });

  if (!result.success) {
    return {
      problems: result.error.issues.map((issue) => ({
        message: issue.message,
        location:
          issue.path.length > 0
            ? { kind: 'json', value: issue.path.join('.') }
            : undefined,
      })),
    };
  }

  return { flowState: result.data };
}
