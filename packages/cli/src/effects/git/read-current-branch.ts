import type { CommonProblem } from '@versionflow/config';
import { createGit } from './create-git.js';

type CurrentBranchOutcome = { branch: string } | { problem: CommonProblem };

/**
 * The checked out branch, or a problem when there is none (a detached or
 * unborn HEAD, no repository, no git). Never throws.
 *
 * With `blockTimeout: false` a slow git is waited for instead of being killed
 * (see `createGit`).
 */
export async function readCurrentBranch({
  cwd,
  blockTimeout,
}: {
  cwd?: string;
  blockTimeout?: boolean;
} = {}): Promise<CurrentBranchOutcome> {
  try {
    // `revparse` trims git's output.
    const branch = await createGit(cwd, { blockTimeout }).revparse([
      '--abbrev-ref',
      'HEAD',
    ]);

    if (branch === 'HEAD' || branch === '') {
      return {
        problem: {
          message:
            'Cannot determine branch name in detached HEAD state. Please check out a named branch and retry.',
        },
      };
    }

    return { branch };
  } catch (error) {
    return {
      problem: {
        message: `Failed to get current git branch: ${error instanceof Error ? error.message : 'Unknown error'}`,
      },
    };
  }
}
