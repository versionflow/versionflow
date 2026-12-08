import { MAX_BODY_LENGTH } from './max-body-length.js';
import { RELEASE_PR_BODY_MARKERS } from './release-pr-body-markers.js';
import { renderBehindBlock } from './render-behind-block.js';
import { replaceMarkedBlock } from './replace-marked-block.js';

/**
 * `body` with the text between the behind markers rewritten, or unchanged when
 * it has no such markers or the result would be longer than 65,536 characters.
 */
export function updateBehindCount(
  body: string,
  input: { behindCount: number; baseBranch: string },
): string {
  const updated = replaceMarkedBlock(
    body,
    RELEASE_PR_BODY_MARKERS.behind,
    renderBehindBlock(input),
  );
  return updated === undefined || updated.length > MAX_BODY_LENGTH
    ? body
    : updated;
}
