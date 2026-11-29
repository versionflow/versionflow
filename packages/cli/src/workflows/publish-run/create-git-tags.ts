import type {
  GitTagCandidate,
  GitTagResult,
} from '../../shared/types/git-tags.js';
import {
  createLightweightTag,
  resolveHeadCommit,
  resolveTagCommit,
} from '../../effects/git/index.js';
import { getGitTagName, planGitTags } from '../../domain/git-tags/index.js';
import { toErrorMessage } from '../../domain/formatting/index.js';

/**
 * Create the local git tags for a publish run, on HEAD as it is when tagging
 * starts. Never throws: a tag that cannot be created, or a HEAD that cannot
 * be resolved, comes back as `failed`. A dry run plans the tags and creates
 * none.
 */
export async function createGitTags({
  candidates,
  dryRun,
  cwd,
}: {
  candidates: GitTagCandidate[];
  dryRun: boolean;
  cwd?: string;
}): Promise<GitTagResult[]> {
  if (candidates.length === 0) {
    return [];
  }

  let headCommit: string;

  try {
    headCommit = await resolveHeadCommit(cwd);
  } catch (error) {
    const message = `Could not resolve HEAD: ${toErrorMessage(error)}`;

    return candidates.map((candidate) => ({
      name: getGitTagName(candidate.packageName, candidate.version),
      package: candidate.packageName,
      flow: candidate.flow,
      version: candidate.version,
      commit: '',
      outcome: 'failed',
      error: message,
    }));
  }

  const existingTagCommits = new Map<string, string>();

  await Promise.all(
    candidates.map(async (candidate) => {
      const name = getGitTagName(candidate.packageName, candidate.version);
      const commit = await resolveTagCommit(name, cwd);

      if (commit !== undefined) {
        existingTagCommits.set(name, commit);
      }
    }),
  );

  const planned = planGitTags({ candidates, existingTagCommits, headCommit });

  if (dryRun) {
    return planned;
  }

  const results: GitTagResult[] = [];

  // One at a time: parallel `git tag` calls would contend for the same lock.
  for (const tag of planned) {
    if (tag.outcome !== 'pending') {
      results.push(tag);
      continue;
    }

    try {
      await createLightweightTag(tag.name, tag.commit, cwd);
      results.push({ ...tag, outcome: 'created' });
    } catch (error) {
      results.push({ ...tag, outcome: 'failed', error: toErrorMessage(error) });
    }
  }

  return results;
}
