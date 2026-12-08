import { RELEASE_PR_BODY_MARKERS } from './release-pr-body-markers.js';
import { renderBehindBlock } from './render-behind-block.js';
import { replaceMarkedBlock } from './replace-marked-block.js';

/**
 * `body` with the text between the behind markers rewritten, or unchanged when
 * it has no such markers.
 */
export function updateBehindCount(
  body: string,
  input: { behindCount: number; baseBranch: string },
): string {
  return (
    replaceMarkedBlock(
      body,
      RELEASE_PR_BODY_MARKERS.behind,
      renderBehindBlock(input),
    ) ?? body
  );
}
