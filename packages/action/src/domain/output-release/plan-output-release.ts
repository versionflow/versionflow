import { compareVersions } from './compare-versions.js';

const PLAIN_VERSION_PATTERN = /^\d+\.\d+\.\d+$/;
const EXACT_TAG_PATTERN = /^v(\d+\.\d+\.\d+)$/;

export type OutputReleasePlan =
  | { state: 'release' }
  | { state: 'released' }
  | { state: 'skip'; reason: string }
  | { state: 'invalid'; problem: string };

/**
 * Decides what to do with a version of the action given the tags of the output
 * repository: `invalid` when it is not plain `x.y.z`, `skip` for `0.0.0` or a
 * version older than the highest exact tag, `released` when its tag exists,
 * `release` otherwise. Only tags of the exact form `v<x.y.z>` count.
 */
export function planOutputRelease(input: {
  version: string;
  tags: string[];
}): OutputReleasePlan {
  const { version, tags } = input;
  if (!PLAIN_VERSION_PATTERN.test(version)) {
    return {
      state: 'invalid',
      problem: `The version ${JSON.stringify(version)} is not a plain x.y.z version.`,
    };
  }
  if (version === '0.0.0') {
    return { state: 'skip', reason: 'Version 0.0.0 is not a release.' };
  }
  const released = tags.flatMap((tag) => {
    const match = EXACT_TAG_PATTERN.exec(tag);
    return match?.[1] === undefined ? [] : [match[1]];
  });
  if (released.includes(version)) return { state: 'released' };

  const highest = released.reduce<string | undefined>(
    (best, candidate) =>
      best === undefined || compareVersions(candidate, best) > 0
        ? candidate
        : best,
    undefined,
  );
  if (highest !== undefined && compareVersions(version, highest) < 0) {
    return {
      state: 'skip',
      reason: `v${version} is older than v${highest}, which is already released.`,
    };
  }
  return { state: 'release' };
}
