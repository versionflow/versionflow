import { getDistTagProblem } from './get-dist-tag-problem.js';

/**
 * What is wrong with `tag` as the dist-tag of a snapshot, or `undefined` when
 * it is usable: on top of the dist-tag rules, it must not be `latest`.
 */
export function getSnapshotTagProblem(tag: string): string | undefined {
  if (tag === 'latest') {
    return 'Must not be "latest" for a snapshot release';
  }

  return getDistTagProblem(tag);
}
