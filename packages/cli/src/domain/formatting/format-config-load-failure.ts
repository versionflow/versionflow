import type { ConfigLoadFailure } from '../../shared/types/config-load-result.js';
import { formatConfigNotFound } from './format-config-not-found.js';
import { formatFatalMessage } from './format-fatal-message.js';
import { formatProblemGroup } from './format-problem-group.js';

/**
 * One message per error line a command prints for a config it could not load:
 * the config group first (only when it has problems), then one group per
 * flow-state file with problems, in the order the files were discovered. A
 * missing config file gives a single message.
 */
export function formatConfigLoadFailure(
  failure: ConfigLoadFailure,
  workspaceRoot: string,
): string[] {
  if ('configNotFound' in failure) {
    return [
      formatFatalMessage(
        formatConfigNotFound(failure.configAbsolutePath, workspaceRoot),
      ),
    ];
  }

  const messages: string[] = [];

  if (failure.problems.config.length > 0) {
    messages.push(
      formatProblemGroup(
        {
          fileAbsolutePath: failure.configAbsolutePath,
          activity: 'resolving config',
          problems: failure.problems.config,
        },
        workspaceRoot,
      ),
    );
  }

  for (const [stateFileAbsolutePath, problems] of Object.entries(
    failure.problems.flowStates,
  )) {
    if (problems.length === 0) {
      continue;
    }

    messages.push(
      formatProblemGroup(
        {
          fileAbsolutePath: stateFileAbsolutePath,
          activity: 'resolving release flow state',
          problems,
        },
        workspaceRoot,
      ),
    );
  }

  return messages;
}
