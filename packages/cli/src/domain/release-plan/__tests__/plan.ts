import type { ChangesetReleasePlan } from '../../../shared/types/release.js';

export function plan(
  changesets: ChangesetReleasePlan[string]['changesets'],
): ChangesetReleasePlan {
  return { stable: { releaseStage: 'stable', changesets } };
}
