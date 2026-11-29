import { STATUS_OPTION } from '../../shared/constants/status-option.js';

/**
 * Validate the `--branch` option of `status`. Omitted means "use the current
 * git branch"; a given value must name something.
 */
export function resolveStatusBranch(
  branch: string | undefined,
): { branch: string | undefined } | { problems: string[] } {
  if (branch === undefined) {
    return { branch: undefined };
  }

  const trimmed = branch.trim();

  if (trimmed === '') {
    return { problems: [`${STATUS_OPTION.branch} must not be empty`] };
  }

  return { branch: trimmed };
}
