import type { CommonProblem } from './common-problem.js';
import type { VersionflowConfig } from '../schemas/index.js';
import { getFriendlyIssueMessage } from './get-friendly-issue-message.js';
import { configSchema } from '../schemas/index.js';
import { validateReleaseFlowsContent } from './release-flows/validate-release-flows-content.js';

/**
 * Checks an already-parsed config. Returns its problems, or the config as the
 * schema outputs it: a copy of the input with the schema's transforms applied.
 */
export function checkConfig(
  rawConfig: unknown,
): { problems: CommonProblem[] } | { config: VersionflowConfig } {
  const result = configSchema.safeParse(rawConfig, {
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

  const problems = validateReleaseFlowsContent(result.data.releaseFlows);

  if (problems.length > 0) {
    return { problems };
  }

  return { config: result.data };
}
