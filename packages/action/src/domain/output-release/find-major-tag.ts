import { compareVersions } from './compare-versions.js';

const EXACT_TAG_PATTERN = /^v(\d+)\.(\d+\.\d+)$/;

/**
 * Names the major tag of `version` (`v<major>`) and gives the sha of the highest
 * exact `v<x.y.z>` tag of that major, or `undefined` when none exists.
 */
export function findMajorTag(input: {
  version: string;
  tags: { name: string; sha: string }[];
}): { name: string; sha: string } | undefined {
  const major = input.version.split('.')[0] ?? '';
  let highest: { rest: string; sha: string } | undefined;
  for (const tag of input.tags) {
    const match = EXACT_TAG_PATTERN.exec(tag.name);
    if (match?.[1] !== major || match[2] === undefined) continue;
    if (highest === undefined || compareVersions(match[2], highest.rest) > 0) {
      highest = { rest: match[2], sha: tag.sha };
    }
  }
  return highest === undefined
    ? undefined
    : { name: `v${major}`, sha: highest.sha };
}
