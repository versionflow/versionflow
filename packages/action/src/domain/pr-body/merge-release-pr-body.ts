import { RELEASE_PR_BODY_MARKERS } from './release-pr-body-markers.js';
import { replaceMarkedBlock } from './replace-marked-block.js';

/**
 * `existing` with its marked region replaced by `region`. A body without the
 * markers is kept below the region.
 */
export function mergeReleasePrBody(
  existing: string | undefined,
  region: string,
): string {
  if (existing === undefined || existing === '') return region;
  return (
    replaceMarkedBlock(existing, RELEASE_PR_BODY_MARKERS.region, region) ??
    `${region}\n\n${existing}`
  );
}
