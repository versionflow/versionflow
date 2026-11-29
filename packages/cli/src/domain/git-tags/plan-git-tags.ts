import type {
  GitTagCandidate,
  GitTagResult,
} from '../../shared/types/git-tags.js';
import { getGitTagName } from './get-git-tag-name.js';

/**
 * Decides what happens to each candidate's tag, given HEAD and the commits of
 * the tags that already exist.
 *
 * - No tag yet: `pending`, to be created on `headCommit`.
 * - Tag on `headCommit`: `alreadyExists`, so a re-run creates nothing.
 * - Tag on another commit: for a version this run published, a `conflict` —
 *   someone tagged a different commit with the version that just went out.
 *   For a catch-up candidate it is `alreadyExists`: the tag marks the commit
 *   that version was released from, and HEAD has simply moved on since.
 *
 * An existing tag is never moved.
 */
export function planGitTags({
  candidates,
  existingTagCommits,
  headCommit,
}: {
  candidates: GitTagCandidate[];
  /** Tag name → the commit it points at, for the tags that exist. */
  existingTagCommits: ReadonlyMap<string, string>;
  headCommit: string;
}): GitTagResult[] {
  return candidates.map((candidate): GitTagResult => {
    const name = getGitTagName(candidate.packageName, candidate.version);
    const base = {
      name,
      package: candidate.packageName,
      flow: candidate.flow,
      version: candidate.version,
      commit: headCommit,
    };
    const existingCommit = existingTagCommits.get(name);

    if (existingCommit === undefined) {
      return { ...base, outcome: 'pending' };
    }

    if (existingCommit === headCommit || candidate.reason === 'catchUp') {
      return { ...base, outcome: 'alreadyExists', existingCommit };
    }

    return { ...base, outcome: 'conflict', existingCommit };
  });
}
