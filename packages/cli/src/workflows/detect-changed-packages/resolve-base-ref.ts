import type { VersionflowConfig } from '@versionflow/config';

import { collectBaseBranchCandidates } from '../../domain/changed-packages/index.js';
import {
  countCommitsSince,
  listExistingRefs,
  listRemotes,
} from '../../effects/git/index.js';

/**
 * The ref this branch most likely forked from, chosen from the release
 * branches the config already names. The nearest fork point wins, which is
 * also what makes a stale local ref lose to a fresher remote-tracking one.
 * At equal distance a local ref wins over a remote one, then config
 * declaration order. `undefined` when no candidate exists as a ref.
 */
export async function resolveBaseRef({
  config,
  currentBranch,
  cwd,
}: {
  config: VersionflowConfig;
  currentBranch: string | undefined;
  cwd?: string;
}): Promise<string | undefined> {
  const [remotes, existingRefs] = await Promise.all([
    listRemotes(cwd),
    listExistingRefs(cwd),
  ]);

  const candidates = collectBaseBranchCandidates({
    config,
    currentBranch,
    remotes,
  });

  // Refs that do not exist cannot be diffed against, and distinct commits are
  // what actually cost anything to rank — `main` and `origin/main` normally
  // point at the same one. The first name wins, which preserves tie-break order.
  const candidateBySha = new Map<string, string>();

  for (const candidate of candidates) {
    const sha = existingRefs.get(candidate);

    if (sha === undefined || candidateBySha.has(sha)) {
      continue;
    }

    candidateBySha.set(sha, candidate);
  }

  const distinctCandidates = Array.from(candidateBySha.values());

  if (distinctCandidates.length === 0) {
    return undefined;
  }

  const ranked = await Promise.all(
    distinctCandidates.map(async (candidate) => ({
      candidate,
      distance: await countCommitsSince(candidate, cwd),
    })),
  );

  // `sort` is stable, so equal distances keep candidate order: local before
  // remote, then config declaration order.
  const [nearest] = ranked
    .filter(
      (entry): entry is { candidate: string; distance: number } =>
        entry.distance !== undefined,
    )
    .sort((first, second) => first.distance - second.distance);

  return nearest?.candidate;
}
