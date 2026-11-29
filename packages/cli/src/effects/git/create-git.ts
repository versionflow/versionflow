import type { SimpleGit } from 'simple-git';
import { getWorkspaceRoot } from '../process/index.js';
import { simpleGit } from 'simple-git';

/** A git call that has produced no output for this long is killed. */
const GIT_BLOCK_TIMEOUT_MS = 5000;

/**
 * A new git client for `cwd` (the workspace root when omitted). Its calls are
 * killed after `GIT_BLOCK_TIMEOUT_MS` without output, unless `blockTimeout`
 * is `false`.
 */
export function createGit(
  cwd?: string,
  { blockTimeout = true }: { blockTimeout?: boolean } = {},
): SimpleGit {
  const baseDir = cwd ?? getWorkspaceRoot();

  return blockTimeout
    ? simpleGit({ baseDir, timeout: { block: GIT_BLOCK_TIMEOUT_MS } })
    : simpleGit({ baseDir });
}
